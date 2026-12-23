#ifndef CAN_JSON_H
#define CAN_JSON_H

#include "can_frame.h"
#include "can_detector.h"

#define JSON_MAX_FRAMES 10

typedef struct {
    /* motor */
    int rpm;
    int sicaklik;
    int yakit;
    /* abs */
    int hiz;
    int abs;
    int fren;
    /* airbag */
    int airbag_aktif;
    /* klima */
    int klima_hedef;
    int klima_kompressor;
    /* direksiyon */
    int direksiyon_aci;
    /* kabin */
    int ic_sicaklik;
    int dis_sicaklik;
    /* lastik */
    int lastik[4]; /* PSI */
    /* bus & IDS telemetrisi */
    int toplam_mesaj;
    int dusurulen_mesaj;
    int toplam_anomali;
    int fuzzer_gonderilen;
    CANFrame son_frameler[JSON_MAX_FRAMES];
    int son_frame_sayisi;
    const AnomaliKayit *anomaliler;
    int anomali_sayisi;
} DashboardVeri;

int json_yaz(const char *dosya_adi, DashboardVeri *veri);

#endif
