#include "can_detector.h"
#include "can_ids.h"
#include <stdio.h>
#include <string.h>

#define FLOOD_ESIGI 5  /* bir tick'te ayni id'den bu kadar mesaj gelirse flood */

void detector_baslat(CANDetector *detector, CANLogger *logger)
{
    int i;
    detector->logger             = logger;
    detector->toplam_anomali     = 0;
    detector->son_anomali_sayisi = 0;
    detector->son_rpm_sayac      = 0;
    detector->rpm_sayac_basladi  = 0;
    for (i = 0; i < MAX_TAKIP_ID; i++)
        detector->sayaclar[i].dolu = 0;
}

/* flood sayacinda id'yi bul veya yeni slot ac */
static IDSayac *sayac_bul(CANDetector *detector, unsigned int id)
{
    int i;
    int bos_slot = -1;

    for (i = 0; i < MAX_TAKIP_ID; i++) {
        if (detector->sayaclar[i].dolu && detector->sayaclar[i].id == id)
            return &detector->sayaclar[i];
        if (!detector->sayaclar[i].dolu && bos_slot == -1)
            bos_slot = i;
    }

    if (bos_slot != -1) {
        detector->sayaclar[bos_slot].id     = id;
        detector->sayaclar[bos_slot].sayac  = 0;
        detector->sayaclar[bos_slot].dolu   = 1;
        return &detector->sayaclar[bos_slot];
    }

    return NULL;
}

static void anomali_logla(CANDetector *detector, CANFrame *frame,
                          double timestamp, int tip, const char *aciklama)
{
    int i;
    AnomaliKayit *kayit;

    printf("[ANOMALI] t=%.3f | ID: 0x%X | DLC: %d | %s\n",
           timestamp, frame->id, frame->dlc, aciklama);

    /* anomaliyi log dosyasina da yaz */
    if (detector->logger != NULL)
        logger_yaz(detector->logger, frame, timestamp);

    /* son anomaliler listesini kaydirarak guncelle (en yeni en basta) */
    for (i = MAX_SON_ANOMALI - 1; i > 0; i--)
        detector->son_anomaliler[i] = detector->son_anomaliler[i - 1];

    kayit = &detector->son_anomaliler[0];
    kayit->timestamp = timestamp;
    kayit->id        = frame->id;
    kayit->dlc       = frame->dlc;
    kayit->tip       = tip;
    snprintf(kayit->aciklama, sizeof(kayit->aciklama), "%s", aciklama);

    if (detector->son_anomali_sayisi < MAX_SON_ANOMALI)
        detector->son_anomali_sayisi++;

    detector->toplam_anomali++;
}

int detector_kontrol(CANDetector *detector, CANFrame *frame, double timestamp)
{
    int rpm;
    IDSayac *sayac;

    /* --- Kural 1: DLC 8'den buyuk olamaz --- */
    if (frame->dlc > 8) {
        anomali_logla(detector, frame, timestamp,
                      ANOMALI_GECERSIZ_DLC, "Gecersiz DLC");
        return ANOMALI_GECERSIZ_DLC;
    }

    /* --- Kural 2: Bilinmeyen ID --- */
    if (frame->id != ID_MOTOR_RPM    &&
        frame->id != ID_MOTOR_SICAK  &&
        frame->id != ID_MOTOR_YAKIT  &&
        frame->id != ID_ABS_TEKERLEK &&
        frame->id != ID_ABS_FREN     &&
        frame->id != ID_AIRBAG       &&
        frame->id != ID_KLIMA        &&
        frame->id != ID_DIREKSIYON   &&
        frame->id != ID_KABIN        &&
        frame->id != ID_LASTIK) {
        anomali_logla(detector, frame, timestamp,
                      ANOMALI_BILINMEYEN_ID, "Bilinmeyen ID");
        return ANOMALI_BILINMEYEN_ID;
    }

    /* --- Kural 3: Deger aralik & SecOC (checksum / rolling counter) kontrolu --- */
    if (frame->id == ID_MOTOR_RPM && frame->dlc == DLC_MOTOR_RPM) {
        unsigned char beklenen_cs = CAN_RPM_CHECKSUM(frame->data[0], frame->data[1], frame->data[2]);
        if (frame->data[3] != beklenen_cs) {
            anomali_logla(detector, frame, timestamp,
                          ANOMALI_SPOOF, "Sahte frame (checksum hatasi)");
            return ANOMALI_SPOOF;
        }
        if (detector->rpm_sayac_basladi && frame->data[2] == detector->son_rpm_sayac) {
            anomali_logla(detector, frame, timestamp,
                          ANOMALI_SPOOF, "Replay saldirisi (tekrar counter)");
            return ANOMALI_SPOOF;
        }
        detector->son_rpm_sayac     = frame->data[2];
        detector->rpm_sayac_basladi = 1;

        rpm = (frame->data[0] << 8) | frame->data[1];
        if (rpm < RPM_MIN || rpm > RPM_MAX) {
            anomali_logla(detector, frame, timestamp,
                          ANOMALI_DEGER_ARALIK, "RPM aralik disi");
            return ANOMALI_DEGER_ARALIK;
        }
    }

    if (frame->id == ID_MOTOR_SICAK && frame->dlc == DLC_MOTOR_SICAK) {
        if (frame->data[0] > SICAK_MAX) {
            anomali_logla(detector, frame, timestamp,
                          ANOMALI_DEGER_ARALIK, "Sicaklik aralik disi");
            return ANOMALI_DEGER_ARALIK;
        }
    }

    if (frame->id == ID_MOTOR_YAKIT && frame->dlc == DLC_MOTOR_YAKIT) {
        if (frame->data[0] > YAKIT_MAX) {
            anomali_logla(detector, frame, timestamp,
                          ANOMALI_DEGER_ARALIK, "Yakit aralik disi");
            return ANOMALI_DEGER_ARALIK;
        }
    }

    /* --- Kural 4: Flood tespiti --- */
    sayac = sayac_bul(detector, frame->id);
    if (sayac != NULL) {
        sayac->sayac++;
        if (sayac->sayac > FLOOD_ESIGI) {
            anomali_logla(detector, frame, timestamp,
                          ANOMALI_FLOOD, "Flood saldirisi");
            return ANOMALI_FLOOD;
        }
    }

    return ANOMALI_YOK;
}

void detector_sayac_sifirla(CANDetector *detector)
{
    int i;
    for (i = 0; i < MAX_TAKIP_ID; i++)
        if (detector->sayaclar[i].dolu)
            detector->sayaclar[i].sayac = 0;
}

void detector_istatistik_yazdir(CANDetector *detector)
{
    printf("\n=== Guvenlik Raporu ===\n");
    printf("Toplam anomali: %d\n", detector->toplam_anomali);
}
