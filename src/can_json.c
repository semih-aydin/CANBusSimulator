#include "can_json.h"
#include <stdio.h>
#ifdef _WIN32
#include <windows.h>
#endif

int json_yaz(const char *dosya_adi, DashboardVeri *veri)
{
    char tmp_dosya[512];
    int i, j;

    snprintf(tmp_dosya, sizeof(tmp_dosya), "%s.tmp", dosya_adi);

    FILE *f = fopen(tmp_dosya, "w");
    if (f == NULL)
        return -1;

    fprintf(f, "{\n");
    fprintf(f, "  \"rpm\": %d,\n",              veri->rpm);
    fprintf(f, "  \"hiz\": %d,\n",              veri->hiz);
    fprintf(f, "  \"sicaklik\": %d,\n",         veri->sicaklik);
    fprintf(f, "  \"yakit\": %d,\n",            veri->yakit);
    fprintf(f, "  \"abs\": %s,\n",              veri->abs    ? "true" : "false");
    fprintf(f, "  \"fren\": %s,\n",             veri->fren   ? "true" : "false");
    fprintf(f, "  \"airbag_aktif\": %s,\n",     veri->airbag_aktif   ? "true" : "false");
    fprintf(f, "  \"klima_hedef\": %d,\n",      veri->klima_hedef);
    fprintf(f, "  \"klima_kompressor\": %s,\n", veri->klima_kompressor ? "true" : "false");
    fprintf(f, "  \"direksiyon_aci\": %d,\n",   veri->direksiyon_aci);
    fprintf(f, "  \"ic_sicaklik\": %d,\n",      veri->ic_sicaklik);
    fprintf(f, "  \"dis_sicaklik\": %d,\n",     veri->dis_sicaklik);
    fprintf(f, "  \"lastik\": [%d, %d, %d, %d],\n",
        veri->lastik[0], veri->lastik[1], veri->lastik[2], veri->lastik[3]);

    fprintf(f, "  \"bus_stats\": {\n");
    fprintf(f, "    \"toplam_mesaj\": %d,\n",      veri->toplam_mesaj);
    fprintf(f, "    \"dusurulen_mesaj\": %d,\n",   veri->dusurulen_mesaj);
    fprintf(f, "    \"toplam_anomali\": %d,\n",    veri->toplam_anomali);
    fprintf(f, "    \"fuzzer_gonderilen\": %d\n",  veri->fuzzer_gonderilen);
    fprintf(f, "  },\n");

    fprintf(f, "  \"frames\": [");
    for (i = 0; i < veri->son_frame_sayisi; i++) {
        const CANFrame *fr = &veri->son_frameler[i];
        int dlc = fr->dlc > 8 ? 8 : fr->dlc;
        fprintf(f, "%s\n    {\"id\": \"0x%03X\", \"dlc\": %d, \"data\": \"",
                i > 0 ? "," : "", fr->id, fr->dlc);
        for (j = 0; j < dlc; j++)
            fprintf(f, "%s%02X", j > 0 ? " " : "", fr->data[j]);
        fprintf(f, "\"}");
    }
    fprintf(f, "%s],\n", veri->son_frame_sayisi > 0 ? "\n  " : "");

    fprintf(f, "  \"anomalies\": [");
    for (i = 0; i < veri->anomali_sayisi && veri->anomaliler != NULL; i++) {
        const AnomaliKayit *a = &veri->anomaliler[i];
        fprintf(f, "%s\n    {\"t\": %.2f, \"id\": \"0x%03X\", \"dlc\": %d, \"tip\": %d, \"aciklama\": \"%s\"}",
                i > 0 ? "," : "", a->timestamp, a->id, a->dlc, a->tip, a->aciklama);
    }
    fprintf(f, "%s]\n", veri->anomali_sayisi > 0 ? "\n  " : "");

    fprintf(f, "}\n");
    fclose(f);

#ifdef _WIN32
    if (!MoveFileExA(tmp_dosya, dosya_adi, MOVEFILE_REPLACE_EXISTING))
        return -1;
#else
    if (rename(tmp_dosya, dosya_adi) != 0)
        return -1;
#endif
    return 0;
}
