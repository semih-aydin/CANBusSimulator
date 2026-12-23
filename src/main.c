#include "can_bus.h"
#include "can_fuzzer.h"
#include "can_detector.h"
#include "can_logger.h"
#include "can_json.h"
#include "can_dbc.h"
#include "ecu_motor.h"
#include "ecu_abs.h"
#include "ecu_dashboard.h"
#include "ecu_airbag.h"
#include "ecu_klima.h"
#include "ecu_direksiyon.h"
#include "ecu_kabin.h"
#include "ecu_lastik.h"
#include <stdio.h>
#include <stdlib.h>
#include <windows.h>

#define ANOMALI_LOG  "logs/anomali.log"
#define CMD_DOSYA    "logs/can_cmd.txt"
#define JSON_DOSYA   "dashboard/public/can_dashboard.json"
#define ADIM_MS      100

static void komut_isle(CANFuzzer *fuzzer, int *auto_fuzz)
{
    FILE *f = fopen(CMD_DOSYA, "r");
    char buf[32];
    if (f == NULL)
        return;

    if (fgets(buf, sizeof(buf), f) != NULL) {
        if (strncmp(buf, "FUZZ_0", 6) == 0)      fuzzer_gonder(fuzzer, FUZZ_GECERSIZ_DLC);
        else if (strncmp(buf, "FUZZ_1", 6) == 0) fuzzer_gonder(fuzzer, FUZZ_BILINMEYEN_ID);
        else if (strncmp(buf, "FUZZ_2", 6) == 0) fuzzer_gonder(fuzzer, FUZZ_DEGER_TASMA);
        else if (strncmp(buf, "FUZZ_3", 6) == 0) fuzzer_gonder(fuzzer, FUZZ_FLOOD);
        else if (strncmp(buf, "FUZZ_5", 6) == 0) fuzzer_gonder(fuzzer, FUZZ_SPOOF);
        else if (strncmp(buf, "AUTO_ON", 7) == 0)  *auto_fuzz = 1;
        else if (strncmp(buf, "AUTO_OFF", 8) == 0) *auto_fuzz = 0;
    }
    fclose(f);
    remove(CMD_DOSYA);
}

int main(int argc, char **argv)
{
    if (argc > 1 && strcmp(argv[1], "--export-dbc") == 0) {
        if (dbc_yaz("logs/canbus.dbc") == 0) {
            printf("DBC exported to logs/canbus.dbc\n");
            return 0;
        }
        return 1;
    }

    CANBus        bus;
    MotorECU      motor;
    AbsECU        abs_ecu;
    DashboardECU  dashboard;
    AirbagECU     airbag;
    KlimaECU      klima;
    DireksiyonECU direksiyon;
    KabinECU      kabin;
    LastikECU     lastik;
    CANFuzzer     fuzzer;
    CANDetector   detector;
    CANLogger     anomali_logger;
    int           adim = 0, i;
    int           auto_fuzz = 1;
    double        timestamp;
    DashboardVeri v;

    srand(42);

    bus_baslat(&bus);
    motor_baslat(&motor, &bus);
    abs_baslat(&abs_ecu, &bus);
    dashboard_baslat(&dashboard, &bus);
    airbag_baslat(&airbag, &bus);
    klima_baslat(&klima, &bus);
    direksiyon_baslat(&direksiyon, &bus);
    kabin_baslat(&kabin, &bus);
    lastik_baslat(&lastik, &bus);
    fuzzer_baslat(&fuzzer, &bus);

    logger_baslat(&anomali_logger, ANOMALI_LOG);
    detector_baslat(&detector, &anomali_logger);
    dbc_yaz("logs/canbus.dbc");

    printf("CAN Bus Simulator baslatildi.\n");

    while (1) {
        int onceki_toplam = bus.toplam_mesaj;
        int yeni_sayisi;
        int son_adet;

        adim++;
        timestamp = adim * (ADIM_MS / 1000.0);

        motor_guncelle(&motor);
        abs_guncelle(&abs_ecu);
        airbag_guncelle(&airbag);
        klima_guncelle(&klima);
        direksiyon_guncelle(&direksiyon);
        kabin_guncelle(&kabin);
        lastik_guncelle(&lastik);

        if (auto_fuzz && adim % 50 == 0)
            fuzzer_gonder(&fuzzer, (adim / 50) % 5);

        komut_isle(&fuzzer, &auto_fuzz);

        while (bus_arbitration_calistir(&bus) != -1)
            ;

        /* Yalnizca bu adimda bus'a eklenen yeni frame'leri kontrol et */
        yeni_sayisi = bus.toplam_mesaj - onceki_toplam;
        if (yeni_sayisi > BUS_KUYRUK_BOYUTU)
            yeni_sayisi = BUS_KUYRUK_BOYUTU;
        for (i = 0; i < yeni_sayisi; i++) {
            int idx = (bus.yazi_indeksi - yeni_sayisi + i + BUS_KUYRUK_BOYUTU) % BUS_KUYRUK_BOYUTU;
            if (bus.dolu[idx])
                detector_kontrol(&detector, &bus.slots[idx], timestamp);
        }

        detector_sayac_sifirla(&detector);
        dashboard_oku(&dashboard);

        v.rpm               = dashboard.rpm;
        v.hiz               = dashboard.tekerlek_hizi[0];
        v.sicaklik          = dashboard.sicaklik;
        v.yakit             = dashboard.yakit;
        v.abs               = dashboard.abs_devrede;
        v.fren              = dashboard.fren_aktif;
        v.airbag_aktif      = dashboard.airbag_aktif;
        v.klima_hedef       = dashboard.klima_hedef;
        v.klima_kompressor  = dashboard.klima_kompressor;
        v.direksiyon_aci    = dashboard.direksiyon_aci;
        v.ic_sicaklik       = dashboard.ic_sicaklik;
        v.dis_sicaklik      = dashboard.dis_sicaklik;
        v.lastik[0]         = dashboard.lastik[0];
        v.lastik[1]         = dashboard.lastik[1];
        v.lastik[2]         = dashboard.lastik[2];
        v.lastik[3]         = dashboard.lastik[3];
        v.toplam_mesaj      = bus.toplam_mesaj;
        v.dusurulen_mesaj   = bus.dusurulen_mesaj;
        v.toplam_anomali    = detector.toplam_anomali;
        v.fuzzer_gonderilen = fuzzer.toplam_gonderilen;
        v.anomaliler        = detector.son_anomaliler;
        v.anomali_sayisi    = detector.son_anomali_sayisi;

        son_adet = bus.toplam_mesaj < JSON_MAX_FRAMES ? bus.toplam_mesaj : JSON_MAX_FRAMES;
        v.son_frame_sayisi = 0;
        for (i = 0; i < son_adet; i++) {
            int idx = (bus.yazi_indeksi - 1 - i + BUS_KUYRUK_BOYUTU) % BUS_KUYRUK_BOYUTU;
            if (bus.dolu[idx])
                v.son_frameler[v.son_frame_sayisi++] = bus.slots[idx];
        }
        json_yaz(JSON_DOSYA, &v);

        Sleep(ADIM_MS);
    }

    logger_kapat(&anomali_logger);
    return 0;
}
