#include "can_bus.h"
#include "can_dbc.h"
#include "can_detector.h"
#include "can_fuzzer.h"
#include "can_ids.h"
#include "can_json.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

static CANFrame make_rpm_frame(int rpm, unsigned char counter, int corrupt_cs)
{
    CANFrame f;
    f.id      = ID_MOTOR_RPM;
    f.dlc     = DLC_MOTOR_RPM;
    f.uzun_id = 0;
    f.rtr     = 0;
    memset(f.data, 0, sizeof(f.data));
    f.data[0] = (unsigned char)((rpm >> 8) & 0xFF);
    f.data[1] = (unsigned char)(rpm & 0xFF);
    f.data[2] = counter;
    f.data[3] = CAN_RPM_CHECKSUM(f.data[0], f.data[1], f.data[2]);
    if (corrupt_cs)
        f.data[3] ^= 0xFF;
    return f;
}

static void test_arbitration_priority(void)
{
    CANBus bus;
    CANFrame f1 = {.id = 0x300, .dlc = 2, .data = {0}, .uzun_id = 0, .rtr = 0};
    CANFrame f2 = {.id = 0x100, .dlc = 2, .data = {0}, .uzun_id = 0, .rtr = 0};
    CANFrame f3 = {.id = 0x200, .dlc = 2, .data = {0}, .uzun_id = 0, .rtr = 0};

    bus_baslat(&bus);
    assert(bus_gonder_iste(&bus, &f1, 3) == 0);
    assert(bus_gonder_iste(&bus, &f2, 1) == 0);
    assert(bus_gonder_iste(&bus, &f3, 2) == 0);

    assert(bus_arbitration_calistir(&bus) == 1);
    assert(bus_arbitration_calistir(&bus) == 2);
    assert(bus_arbitration_calistir(&bus) == 3);
    assert(bus_arbitration_calistir(&bus) == -1);
    assert(bus.toplam_mesaj == 3);
}

static void test_ring_buffer_wrap_and_drop_count(void)
{
    CANBus bus;
    CANFrame f = make_rpm_frame(2000, 1, 0);
    int i;

    bus_baslat(&bus);
    for (i = 0; i < BUS_KUYRUK_BOYUTU + 8; i++)
        bus_yaz(&bus, &f);

    assert(bus.toplam_mesaj == BUS_KUYRUK_BOYUTU + 8);
    assert(bus.yazi_indeksi == 8);

    for (i = 0; i < MAX_BEKLEYEN; i++)
        assert(bus_gonder_iste(&bus, &f, i) == 0);
    assert(bus_gonder_iste(&bus, &f, 99) == -1);
    assert(bus.dusurulen_mesaj == 1);
}

static void test_detector_rules_and_flood_reset(void)
{
    CANDetector det;
    CANFrame bad_dlc = {.id = ID_MOTOR_RPM, .dlc = 9, .data = {0}, .uzun_id = 0, .rtr = 0};
    CANFrame bad_id  = {.id = 0x555, .dlc = 2, .data = {0}, .uzun_id = 0, .rtr = 0};
    CANFrame bad_rpm = make_rpm_frame(60000, 1, 0);
    int i;

    detector_baslat(&det, NULL);
    assert(detector_kontrol(&det, &bad_dlc, 0.1) == ANOMALI_GECERSIZ_DLC);
    assert(detector_kontrol(&det, &bad_id,  0.2) == ANOMALI_BILINMEYEN_ID);
    assert(detector_kontrol(&det, &bad_rpm, 0.3) == ANOMALI_DEGER_ARALIK);
    assert(det.son_anomali_sayisi == 3);
    assert(det.son_anomaliler[0].tip == ANOMALI_DEGER_ARALIK);

    for (i = 0; i < 5; i++) {
        CANFrame ok = make_rpm_frame(3000, (unsigned char)(10 + i), 0);
        assert(detector_kontrol(&det, &ok, 0.4) == ANOMALI_YOK);
    }
    CANFrame flood_frame = make_rpm_frame(3000, 15, 0);
    assert(detector_kontrol(&det, &flood_frame, 0.4) == ANOMALI_FLOOD);

    detector_sayac_sifirla(&det);
    CANFrame after_reset = make_rpm_frame(3000, 16, 0);
    assert(detector_kontrol(&det, &after_reset, 0.5) == ANOMALI_YOK);
}

static void test_spoof_and_replay_detection(void)
{
    CANDetector det;
    CANFrame valid1  = make_rpm_frame(2500, 1, 0);
    CANFrame replay1 = make_rpm_frame(2500, 1, 0);
    CANFrame spoofed = make_rpm_frame(4000, 2, 1);

    detector_baslat(&det, NULL);
    assert(detector_kontrol(&det, &valid1,  0.1) == ANOMALI_YOK);
    assert(detector_kontrol(&det, &replay1, 0.2) == ANOMALI_SPOOF);
    assert(detector_kontrol(&det, &spoofed, 0.3) == ANOMALI_SPOOF);
}

static void test_fuzzer_caught_by_detector(void)
{
    CANBus bus;
    CANFuzzer fuzzer;
    CANDetector det;
    int tips[] = {FUZZ_GECERSIZ_DLC, FUZZ_BILINMEYEN_ID, FUZZ_DEGER_TASMA, FUZZ_FLOOD, FUZZ_SPOOF};
    int k, i;

    bus_baslat(&bus);
    fuzzer_baslat(&fuzzer, &bus);
    detector_baslat(&det, NULL);

    for (k = 0; k < 5; k++) {
        int before = det.toplam_anomali;
        int start_idx = bus.yazi_indeksi;
        int prev_total = bus.toplam_mesaj;
        fuzzer_gonder(&fuzzer, tips[k]);
        int count = bus.toplam_mesaj - prev_total;
        for (i = 0; i < count; i++) {
            int idx = (start_idx + i) % BUS_KUYRUK_BOYUTU;
            detector_kontrol(&det, &bus.slots[idx], 1.0 + k);
        }
        detector_sayac_sifirla(&det);
        assert(det.toplam_anomali > before);
    }
}

static void test_atomic_json_write(void)
{
    DashboardVeri v;
    AnomaliKayit a = {.timestamp = 1.5, .id = 0x555, .dlc = 2, .tip = ANOMALI_BILINMEYEN_ID, .aciklama = "Bilinmeyen ID"};
    FILE *f;
    char buf[2048];
    size_t n;

    memset(&v, 0, sizeof(v));
    v.rpm = 3200;
    v.hiz = 110;
    v.toplam_mesaj = 42;
    v.toplam_anomali = 1;
    v.son_frame_sayisi = 1;
    v.son_frameler[0] = make_rpm_frame(3200, 1, 0);
    v.anomaliler = &a;
    v.anomali_sayisi = 1;

    assert(json_yaz("bin/test_dashboard.json", &v) == 0);
    assert(fopen("bin/test_dashboard.json.tmp", "r") == NULL);

    f = fopen("bin/test_dashboard.json", "r");
    assert(f != NULL);
    n = fread(buf, 1, sizeof(buf) - 1, f);
    buf[n] = '\0';
    fclose(f);
    remove("bin/test_dashboard.json");

    assert(strstr(buf, "\"rpm\": 3200") != NULL);
    assert(strstr(buf, "\"bus_stats\"") != NULL);
    assert(strstr(buf, "\"0x100\"") != NULL);
    assert(strstr(buf, "\"Bilinmeyen ID\"") != NULL);
}

static void test_dbc_export(void)
{
    FILE *f;
    char buf[4096];
    size_t n;

    assert(dbc_yaz("bin/test_canbus.dbc") == 0);
    f = fopen("bin/test_canbus.dbc", "r");
    assert(f != NULL);
    n = fread(buf, 1, sizeof(buf) - 1, f);
    buf[n] = '\0';
    fclose(f);
    remove("bin/test_canbus.dbc");

    assert(strstr(buf, "BO_ 256 Motor_RPM: 4 MotorECU") != NULL);
    assert(strstr(buf, "SG_ Rolling_Counter") != NULL);
    assert(strstr(buf, "BO_ 772 Tire_Pressure: 4 LastikECU") != NULL);
}

int main(void)
{
    test_arbitration_priority();
    test_ring_buffer_wrap_and_drop_count();
    test_detector_rules_and_flood_reset();
    test_spoof_and_replay_detection();
    test_fuzzer_caught_by_detector();
    test_atomic_json_write();
    test_dbc_export();
    printf("ALL CAN UNIT TESTS PASSED (7/7)\n");
    return 0;
}
