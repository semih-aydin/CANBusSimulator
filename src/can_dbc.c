#include "can_dbc.h"
#include "can_ids.h"
#include <stdio.h>

int dbc_yaz(const char *dosya_adi)
{
    FILE *f = fopen(dosya_adi, "w");
    if (f == NULL)
        return -1;

    fprintf(f, "VERSION \"\"\n\n");
    fprintf(f, "NS_ :\n\nBS_:\n\n");
    fprintf(f, "BU_: MotorECU ABSECU AirbagECU KlimaECU DireksiyonECU KabinECU LastikECU Dashboard\n\n");

    fprintf(f, "BO_ %u Motor_RPM: %d MotorECU\n", ID_MOTOR_RPM, DLC_MOTOR_RPM);
    fprintf(f, " SG_ Engine_RPM : 7|16@0+ (1,0) [0|8000] \"rpm\" Dashboard\n");
    fprintf(f, " SG_ Rolling_Counter : 23|8@0+ (1,0) [0|255] \"\" Dashboard\n");
    fprintf(f, " SG_ Checksum : 31|8@0+ (1,0) [0|255] \"\" Dashboard\n\n");

    fprintf(f, "BO_ %u Motor_Temp: %d MotorECU\n", ID_MOTOR_SICAK, DLC_MOTOR_SICAK);
    fprintf(f, " SG_ Coolant_Temp : 7|8@0+ (1,0) [0|120] \"C\" Dashboard\n\n");

    fprintf(f, "BO_ %u Motor_Fuel: %d MotorECU\n", ID_MOTOR_YAKIT, DLC_MOTOR_YAKIT);
    fprintf(f, " SG_ Fuel_Level : 7|8@0+ (1,0) [0|100] \"%%\" Dashboard\n\n");

    fprintf(f, "BO_ %u ABS_WheelSpeed: %d ABSECU\n", ID_ABS_TEKERLEK, DLC_ABS_TEKERLEK);
    fprintf(f, " SG_ Speed_FL : 7|8@0+ (1,0) [0|250] \"km/h\" Dashboard\n");
    fprintf(f, " SG_ Speed_FR : 15|8@0+ (1,0) [0|250] \"km/h\" Dashboard\n");
    fprintf(f, " SG_ Speed_RL : 23|8@0+ (1,0) [0|250] \"km/h\" Dashboard\n");
    fprintf(f, " SG_ Speed_RR : 31|8@0+ (1,0) [0|250] \"km/h\" Dashboard\n\n");

    fprintf(f, "BO_ %u ABS_Status: %d ABSECU\n", ID_ABS_FREN, DLC_ABS_FREN);
    fprintf(f, " SG_ Brake_Active : 7|8@0+ (1,0) [0|1] \"\" Dashboard\n");
    fprintf(f, " SG_ ABS_Active : 15|8@0+ (1,0) [0|1] \"\" Dashboard\n\n");

    fprintf(f, "BO_ %u Airbag_Status: 2 AirbagECU\n", ID_AIRBAG);
    fprintf(f, " SG_ Airbag_Deployed : 15|8@0+ (1,0) [0|1] \"\" Dashboard\n\n");

    fprintf(f, "BO_ %u Climate_Control: 2 KlimaECU\n", ID_KLIMA);
    fprintf(f, " SG_ Target_Temp : 7|8@0+ (1,0) [16|30] \"C\" Dashboard\n");
    fprintf(f, " SG_ AC_Compressor : 15|8@0+ (1,0) [0|1] \"\" Dashboard\n\n");

    fprintf(f, "BO_ %u Steering_Angle: 2 DireksiyonECU\n", ID_DIREKSIYON);
    fprintf(f, " SG_ Steering_Deg : 7|16@0+ (1,-540) [-540|540] \"deg\" Dashboard\n\n");

    fprintf(f, "BO_ %u Cabin_Temp: 2 KabinECU\n", ID_KABIN);
    fprintf(f, " SG_ Cabin_C : 7|8@0+ (1,-40) [-40|80] \"C\" Dashboard\n");
    fprintf(f, " SG_ Outside_C : 15|8@0+ (1,-40) [-40|80] \"C\" Dashboard\n\n");

    fprintf(f, "BO_ %u Tire_Pressure: 4 LastikECU\n", ID_LASTIK);
    fprintf(f, " SG_ Tire_FL : 7|8@0+ (1,0) [0|60] \"PSI\" Dashboard\n");
    fprintf(f, " SG_ Tire_FR : 15|8@0+ (1,0) [0|60] \"PSI\" Dashboard\n");
    fprintf(f, " SG_ Tire_RL : 23|8@0+ (1,0) [0|60] \"PSI\" Dashboard\n");
    fprintf(f, " SG_ Tire_RR : 31|8@0+ (1,0) [0|60] \"PSI\" Dashboard\n");

    fclose(f);
    return 0;
}
