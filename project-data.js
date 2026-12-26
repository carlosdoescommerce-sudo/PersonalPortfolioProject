// Fictional training data for Sign-in Log Triage and Jail Incident Rates.
// The same rows are in signin-log.csv and incident-reports.csv.
const SIGNIN_CSV = `event_id,time,account,source_ip,app,result,mfa
S1000,2026-10-12 02:30:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1001,2026-10-12 02:35:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1002,2026-10-12 02:40:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1003,2026-10-12 02:45:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1004,2026-10-12 02:50:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1005,2026-10-12 02:55:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1006,2026-10-12 07:26:55,q.hale,192.0.2.10,Portal,Success,Passed
S1007,2026-10-12 07:27:41,l.ferris,192.0.2.10,Portal,Success,Passed
S1008,2026-10-12 07:31:42,v.moss,198.51.100.41,Portal,Success,Passed
S1009,2026-10-12 07:33:56,p.lund,198.51.100.35,Portal,Success,Passed
S1010,2026-10-12 07:34:32,h.boyd,198.51.100.27,Portal,Wrong password,
S1011,2026-10-12 07:34:57,h.boyd,198.51.100.27,Portal,Wrong password,
S1012,2026-10-12 07:35:22,h.boyd,198.51.100.27,Portal,Success,Passed
S1013,2026-10-12 07:44:04,d.whitlock,192.0.2.10,Portal,Success,Passed
S1014,2026-10-12 07:50:05,o.webb,192.0.2.10,Portal,Success,Passed
S1015,2026-10-12 07:54:38,r.simms,198.51.100.37,Portal,Success,Passed
S1016,2026-10-12 07:55:18,s.dorsey,192.0.2.10,Portal,Success,Passed
S1017,2026-10-12 08:01:12,a.reyes,192.0.2.10,Portal,Success,Passed
S1018,2026-10-12 08:05:59,n.grady,198.51.100.33,Portal,Success,Not set up
S1019,2026-10-12 08:08:10,j.pike,198.51.100.29,Portal,Wrong password,
S1020,2026-10-12 08:08:35,j.pike,198.51.100.29,Portal,Wrong password,
S1021,2026-10-12 08:09:00,j.pike,198.51.100.29,Portal,Success,Passed
S1022,2026-10-12 08:27:15,i.salas,192.0.2.10,Portal,Success,Passed
S1023,2026-10-12 08:40:42,b.lang,192.0.2.10,Portal,Success,Passed
S1024,2026-10-12 08:50:34,e.marsh,192.0.2.10,Portal,Success,Passed
S1025,2026-10-12 08:54:31,f.kovac,198.51.100.25,Portal,Wrong password,
S1026,2026-10-12 08:54:56,f.kovac,198.51.100.25,Portal,Wrong password,
S1027,2026-10-12 08:55:21,f.kovac,198.51.100.25,Portal,Success,Passed
S1028,2026-10-12 08:57:27,k.nolan,192.0.2.10,Portal,Success,Passed
S1029,2026-10-12 09:00:34,g.tran,198.51.100.26,Portal,Success,Passed
S1030,2026-10-12 09:06:24,c.osei,192.0.2.10,Portal,Success,Passed
S1031,2026-10-12 09:43:56,p.lund,198.51.100.35,Mail,Success,Passed
S1032,2026-10-12 12:00:41,l.ferris,192.0.2.10,Mail,Success,Passed
S1033,2026-10-12 13:14:59,n.grady,198.51.100.33,Mail,Success,Not set up
S1034,2026-10-12 13:36:12,a.reyes,192.0.2.10,Mail,Success,Passed
S1035,2026-10-12 13:40:24,c.osei,192.0.2.10,Files,Success,Passed
S1036,2026-10-12 13:51:42,b.lang,192.0.2.10,Mail,Success,Passed
S1037,2026-10-12 14:11:55,q.hale,192.0.2.10,Files,Success,Passed
S1038,2026-10-13 02:30:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1039,2026-10-13 02:35:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1040,2026-10-13 02:40:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1041,2026-10-13 02:45:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1042,2026-10-13 02:50:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1043,2026-10-13 02:55:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1044,2026-10-13 07:24:58,p.lund,198.51.100.35,Portal,Success,Passed
S1045,2026-10-13 07:39:31,l.ferris,192.0.2.10,Portal,Success,Passed
S1046,2026-10-13 07:41:06,a.reyes,198.51.100.20,Portal,Success,Passed
S1047,2026-10-13 07:49:12,t.abbott,192.0.2.10,Portal,Success,Passed
S1048,2026-10-13 08:02:21,v.moss,198.51.100.41,Portal,Success,Passed
S1049,2026-10-13 08:06:34,g.tran,198.51.100.26,Portal,Wrong password,
S1050,2026-10-13 08:06:59,g.tran,198.51.100.26,Portal,Success,Passed
S1051,2026-10-13 08:27:25,e.marsh,192.0.2.10,Portal,Success,Passed
S1052,2026-10-13 08:38:47,j.pike,198.51.100.29,Portal,Wrong password,
S1053,2026-10-13 08:39:12,j.pike,198.51.100.29,Portal,Wrong password,
S1054,2026-10-13 08:39:37,j.pike,198.51.100.29,Portal,Success,Passed
S1055,2026-10-13 08:41:58,q.hale,198.51.100.36,Portal,Success,Passed
S1056,2026-10-13 08:52:34,s.dorsey,192.0.2.10,Portal,Wrong password,
S1057,2026-10-13 08:52:59,s.dorsey,192.0.2.10,Portal,Wrong password,
S1058,2026-10-13 08:53:24,s.dorsey,192.0.2.10,Portal,Success,Passed
S1059,2026-10-13 08:55:56,f.kovac,192.0.2.10,Portal,Success,Passed
S1060,2026-10-13 08:56:46,d.whitlock,198.51.100.23,Portal,Success,Passed
S1061,2026-10-13 09:05:08,h.boyd,192.0.2.10,Portal,Success,Passed
S1062,2026-10-13 09:06:41,b.lang,192.0.2.10,Portal,Success,Passed
S1063,2026-10-13 09:09:33,c.osei,192.0.2.10,Portal,Success,Passed
S1064,2026-10-13 09:11:35,u.keane,198.51.100.40,Portal,Success,Passed
S1065,2026-10-13 11:12:56,f.kovac,192.0.2.10,Mail,Success,Passed
S1066,2026-10-13 12:52:21,v.moss,198.51.100.41,Mail,Success,Passed
S1067,2026-10-13 13:15:06,a.reyes,198.51.100.20,Files,Success,Passed
S1068,2026-10-13 14:20:37,j.pike,198.51.100.29,Mail,Success,Passed
S1069,2026-10-13 15:42:24,s.dorsey,192.0.2.10,Files,Success,Passed
S1070,2026-10-13 15:43:59,g.tran,198.51.100.26,Mail,Success,Passed
S1071,2026-10-13 15:52:35,u.keane,198.51.100.40,Files,Success,Passed
S1072,2026-10-14 02:30:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1073,2026-10-14 02:35:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1074,2026-10-14 02:40:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1075,2026-10-14 02:45:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1076,2026-10-14 02:50:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1077,2026-10-14 02:55:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1078,2026-10-14 07:56:31,h.boyd,192.0.2.10,Portal,Wrong password,
S1079,2026-10-14 07:56:56,h.boyd,192.0.2.10,Portal,Wrong password,
S1080,2026-10-14 07:57:21,h.boyd,192.0.2.10,Portal,Success,Passed
S1081,2026-10-14 07:58:03,o.webb,198.51.100.34,Portal,Success,Passed
S1082,2026-10-14 08:02:27,i.salas,192.0.2.10,Portal,Success,Passed
S1083,2026-10-14 08:04:00,j.pike,198.51.100.29,Mail,Wrong password,
S1084,2026-10-14 08:04:38,j.pike,198.51.100.29,Mail,Wrong password,
S1085,2026-10-14 08:05:16,j.pike,198.51.100.29,Mail,Wrong password,
S1086,2026-10-14 08:05:54,j.pike,198.51.100.29,Mail,Wrong password,
S1087,2026-10-14 08:06:32,j.pike,198.51.100.29,Mail,Wrong password,
S1088,2026-10-14 08:07:10,j.pike,198.51.100.29,Mail,Wrong password,
S1089,2026-10-14 08:07:48,j.pike,198.51.100.29,Mail,Wrong password,
S1090,2026-10-14 08:08:26,j.pike,198.51.100.29,Mail,Wrong password,
S1091,2026-10-14 08:09:04,j.pike,198.51.100.29,Mail,Wrong password,
S1092,2026-10-14 08:09:42,j.pike,198.51.100.29,Mail,Wrong password,
S1093,2026-10-14 08:10:20,j.pike,198.51.100.29,Mail,Wrong password,
S1094,2026-10-14 08:10:58,j.pike,198.51.100.29,Mail,Wrong password,
S1095,2026-10-14 08:15:33,c.osei,192.0.2.10,Portal,Success,Passed
S1096,2026-10-14 08:18:52,m.ortiz,192.0.2.10,Portal,Wrong password,
S1097,2026-10-14 08:19:17,m.ortiz,192.0.2.10,Portal,Success,Passed
S1098,2026-10-14 08:20:00,j.pike,198.51.100.29,Portal,Success,Passed
S1099,2026-10-14 08:21:15,p.lund,192.0.2.10,Portal,Success,Passed
S1100,2026-10-14 08:22:45,u.keane,198.51.100.40,Portal,Success,Passed
S1101,2026-10-14 08:22:50,b.lang,192.0.2.10,Portal,Wrong password,
S1102,2026-10-14 08:23:15,b.lang,192.0.2.10,Portal,Success,Passed
S1103,2026-10-14 08:29:22,d.whitlock,192.0.2.10,Portal,Success,Passed
S1104,2026-10-14 08:33:31,v.moss,192.0.2.10,Portal,Success,Passed
S1105,2026-10-14 08:35:29,q.hale,192.0.2.10,Portal,Success,Passed
S1106,2026-10-14 08:36:52,t.abbott,198.51.100.39,Portal,Success,Passed
S1107,2026-10-14 08:41:37,j.pike,192.0.2.10,Portal,Success,Passed
S1108,2026-10-14 09:01:14,a.reyes,198.51.100.20,Portal,Success,Passed
S1109,2026-10-14 09:01:36,n.grady,198.51.100.33,Portal,Success,Not set up
S1110,2026-10-14 09:02:01,s.dorsey,192.0.2.10,Portal,Success,Passed
S1111,2026-10-14 09:03:50,r.simms,192.0.2.10,Portal,Success,Passed
S1112,2026-10-14 09:10:07,g.tran,192.0.2.10,Portal,Success,Passed
S1113,2026-10-14 09:11:03,f.kovac,192.0.2.10,Portal,Wrong password,
S1114,2026-10-14 09:11:28,f.kovac,192.0.2.10,Portal,Success,Passed
S1115,2026-10-14 09:11:35,e.marsh,192.0.2.10,Portal,Success,Passed
S1116,2026-10-14 10:58:33,c.osei,192.0.2.10,Files,Success,Passed
S1117,2026-10-14 11:03:45,u.keane,198.51.100.40,Files,Success,Passed
S1118,2026-10-14 11:23:15,b.lang,192.0.2.10,Files,Success,Passed
S1119,2026-10-14 12:20:07,g.tran,192.0.2.10,Mail,Success,Passed
S1120,2026-10-14 12:22:52,t.abbott,198.51.100.39,Files,Success,Passed
S1121,2026-10-14 12:38:03,o.webb,198.51.100.34,Files,Success,Passed
S1122,2026-10-14 13:34:14,a.reyes,198.51.100.20,Files,Success,Passed
S1123,2026-10-14 13:53:28,f.kovac,192.0.2.10,Files,Success,Passed
S1124,2026-10-14 14:26:50,r.simms,192.0.2.10,Files,Success,Passed
S1125,2026-10-14 14:33:17,m.ortiz,192.0.2.10,Mail,Success,Passed
S1126,2026-10-14 15:08:37,j.pike,192.0.2.10,Mail,Success,Passed
S1127,2026-10-14 15:29:27,i.salas,192.0.2.10,Mail,Success,Passed
S1128,2026-10-14 15:30:35,e.marsh,192.0.2.10,Files,Success,Passed
S1129,2026-10-14 15:51:36,n.grady,198.51.100.33,Mail,Success,Not set up
S1130,2026-10-15 02:30:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1131,2026-10-15 02:35:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1132,2026-10-15 02:40:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1133,2026-10-15 02:45:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1134,2026-10-15 02:50:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1135,2026-10-15 02:55:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1136,2026-10-15 07:20:35,h.boyd,192.0.2.10,Portal,Success,Passed
S1137,2026-10-15 07:23:50,i.salas,198.51.100.28,Portal,Success,Passed
S1138,2026-10-15 07:23:52,a.reyes,192.0.2.10,Portal,Success,Passed
S1139,2026-10-15 07:29:00,r.simms,192.0.2.10,Portal,Success,Passed
S1140,2026-10-15 07:31:29,v.moss,198.51.100.41,Portal,Wrong password,
S1141,2026-10-15 07:31:54,v.moss,198.51.100.41,Portal,Wrong password,
S1142,2026-10-15 07:32:19,v.moss,198.51.100.41,Portal,Success,Passed
S1143,2026-10-15 07:38:58,s.dorsey,192.0.2.10,Portal,Success,Passed
S1144,2026-10-15 07:52:23,t.abbott,198.51.100.39,Portal,Success,Passed
S1145,2026-10-15 08:08:20,n.grady,192.0.2.10,Portal,Wrong password,
S1146,2026-10-15 08:08:45,n.grady,192.0.2.10,Portal,Success,Not set up
S1147,2026-10-15 08:13:07,l.ferris,192.0.2.10,Portal,Success,Passed
S1148,2026-10-15 08:19:55,e.marsh,192.0.2.10,Portal,Success,Passed
S1149,2026-10-15 08:22:16,b.lang,192.0.2.10,Portal,Success,Passed
S1150,2026-10-15 08:26:16,g.tran,192.0.2.10,Portal,Success,Passed
S1151,2026-10-15 08:26:47,q.hale,198.51.100.36,Portal,Success,Passed
S1152,2026-10-15 08:27:55,p.lund,192.0.2.10,Portal,Success,Passed
S1153,2026-10-15 08:47:25,k.nolan,192.0.2.10,Portal,Success,Passed
S1154,2026-10-15 08:50:21,m.ortiz,192.0.2.10,Portal,Success,Passed
S1155,2026-10-15 08:56:18,f.kovac,198.51.100.25,Portal,Success,Passed
S1156,2026-10-15 09:03:06,j.pike,198.51.100.29,Portal,Success,Passed
S1157,2026-10-15 09:15:55,c.osei,192.0.2.10,Portal,Success,Passed
S1158,2026-10-15 10:04:58,s.dorsey,192.0.2.10,Files,Success,Passed
S1159,2026-10-15 10:06:23,t.abbott,198.51.100.39,Files,Success,Passed
S1160,2026-10-15 11:33:45,n.grady,192.0.2.10,Files,Success,Not set up
S1161,2026-10-15 12:31:50,i.salas,198.51.100.28,Mail,Success,Passed
S1162,2026-10-15 12:52:19,v.moss,198.51.100.41,Mail,Success,Passed
S1163,2026-10-15 13:42:16,g.tran,192.0.2.10,Files,Success,Passed
S1164,2026-10-15 14:22:07,l.ferris,192.0.2.10,Files,Success,Passed
S1165,2026-10-15 14:31:35,h.boyd,192.0.2.10,Mail,Success,Passed
S1166,2026-10-15 15:24:25,k.nolan,192.0.2.10,Mail,Success,Passed
S1167,2026-10-15 15:32:06,j.pike,198.51.100.29,Mail,Success,Passed
S1168,2026-10-15 15:34:47,q.hale,198.51.100.36,Mail,Success,Passed
S1169,2026-10-15 21:12:00,e.marsh,198.51.100.201,Mail,Success,Passed
S1170,2026-10-15 23:06:01,e.marsh,203.0.113.44,Mail,Wrong password,
S1171,2026-10-15 23:07:25,c.osei,203.0.113.44,Mail,Wrong password,
S1172,2026-10-15 23:08:40,l.ferris,203.0.113.44,Mail,Wrong password,
S1173,2026-10-15 23:09:55,q.hale,203.0.113.44,Mail,Wrong password,
S1174,2026-10-15 23:11:20,m.ortiz,203.0.113.44,Mail,Wrong password,
S1175,2026-10-15 23:12:44,o.webb,203.0.113.44,Mail,Wrong password,
S1176,2026-10-15 23:13:53,t.abbott,203.0.113.44,Mail,Wrong password,
S1177,2026-10-15 23:15:08,b.lang,203.0.113.44,Mail,Wrong password,
S1178,2026-10-15 23:16:37,g.tran,203.0.113.44,Mail,Wrong password,
S1179,2026-10-15 23:17:59,u.keane,203.0.113.44,Mail,Wrong password,
S1180,2026-10-15 23:19:02,h.boyd,203.0.113.44,Mail,Wrong password,
S1181,2026-10-15 23:20:31,d.whitlock,203.0.113.44,Mail,Wrong password,
S1182,2026-10-15 23:21:36,f.kovac,203.0.113.44,Mail,Wrong password,
S1183,2026-10-15 23:22:59,n.grady,203.0.113.44,Mail,Success,Not set up
S1184,2026-10-15 23:24:31,r.simms,203.0.113.44,Mail,Wrong password,
S1185,2026-10-15 23:25:38,i.salas,203.0.113.44,Mail,Wrong password,
S1186,2026-10-15 23:26:59,j.pike,203.0.113.44,Mail,Wrong password,
S1187,2026-10-15 23:28:09,p.lund,203.0.113.44,Mail,Wrong password,
S1188,2026-10-15 23:29:34,v.moss,203.0.113.44,Mail,Wrong password,
S1189,2026-10-15 23:38:24,n.grady,203.0.113.44,Files,Success,Not set up
S1190,2026-10-16 02:30:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1191,2026-10-16 02:35:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1192,2026-10-16 02:40:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1193,2026-10-16 02:45:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1194,2026-10-16 02:50:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1195,2026-10-16 02:55:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1196,2026-10-16 06:48:00,e.marsh,198.51.100.201,Portal,Success,Passed
S1197,2026-10-16 07:20:01,u.keane,192.0.2.10,Portal,Success,Passed
S1198,2026-10-16 07:21:13,i.salas,198.51.100.28,Portal,Wrong password,
S1199,2026-10-16 07:21:38,i.salas,198.51.100.28,Portal,Success,Passed
S1200,2026-10-16 07:34:33,q.hale,192.0.2.10,Portal,Wrong password,
S1201,2026-10-16 07:34:58,q.hale,192.0.2.10,Portal,Wrong password,
S1202,2026-10-16 07:35:23,q.hale,192.0.2.10,Portal,Success,Passed
S1203,2026-10-16 07:45:59,b.lang,198.51.100.21,Portal,Success,Passed
S1204,2026-10-16 07:49:08,r.simms,192.0.2.10,Portal,Success,Passed
S1205,2026-10-16 07:54:14,j.pike,192.0.2.10,Portal,Success,Passed
S1206,2026-10-16 07:55:01,p.lund,192.0.2.10,Portal,Success,Passed
S1207,2026-10-16 07:56:27,a.reyes,192.0.2.10,Portal,Success,Passed
S1208,2026-10-16 08:11:48,h.boyd,198.51.100.27,Portal,Success,Passed
S1209,2026-10-16 08:13:31,s.dorsey,192.0.2.10,Portal,Success,Passed
S1210,2026-10-16 08:16:32,v.moss,192.0.2.10,Portal,Success,Passed
S1211,2026-10-16 08:18:28,t.abbott,198.51.100.39,Portal,Success,Passed
S1212,2026-10-16 08:26:58,o.webb,192.0.2.10,Portal,Success,Passed
S1213,2026-10-16 08:30:06,l.ferris,198.51.100.31,Portal,Success,Passed
S1214,2026-10-16 08:42:55,d.whitlock,192.0.2.10,Portal,Success,Passed
S1215,2026-10-16 08:48:22,n.grady,192.0.2.10,Portal,Success,Not set up
S1216,2026-10-16 08:49:13,m.ortiz,192.0.2.10,Portal,Success,Passed
S1217,2026-10-16 09:10:18,g.tran,198.51.100.26,Portal,Success,Passed
S1218,2026-10-16 09:14:57,k.nolan,192.0.2.10,Portal,Success,Passed
S1219,2026-10-16 09:18:59,c.osei,198.51.100.22,Portal,Wrong password,
S1220,2026-10-16 09:19:24,c.osei,198.51.100.22,Portal,Wrong password,
S1221,2026-10-16 09:19:49,c.osei,198.51.100.22,Portal,Success,Passed
S1222,2026-10-16 09:20:25,f.kovac,192.0.2.10,Portal,Success,Passed
S1223,2026-10-16 10:56:01,u.keane,192.0.2.10,Mail,Success,Passed
S1224,2026-10-16 11:43:14,j.pike,192.0.2.10,Files,Success,Passed
S1225,2026-10-16 11:54:25,f.kovac,192.0.2.10,Mail,Success,Passed
S1226,2026-10-16 12:39:38,i.salas,198.51.100.28,Mail,Success,Passed
S1227,2026-10-16 12:40:27,a.reyes,192.0.2.10,Files,Success,Passed
S1228,2026-10-16 12:52:59,b.lang,198.51.100.21,Files,Success,Passed
S1229,2026-10-16 13:56:13,m.ortiz,192.0.2.10,Mail,Success,Passed
S1230,2026-10-16 14:25:57,k.nolan,192.0.2.10,Mail,Success,Passed
S1231,2026-10-16 14:38:55,d.whitlock,192.0.2.10,Files,Success,Passed
S1232,2026-10-16 15:51:22,n.grady,192.0.2.10,Files,Success,Not set up
S1233,2026-10-16 15:54:48,h.boyd,198.51.100.27,Files,Success,Passed
S1234,2026-10-16 15:57:06,l.ferris,198.51.100.31,Mail,Success,Passed
S1235,2026-10-16 17:03:18,g.tran,198.51.100.26,Files,Success,Passed
S1236,2026-10-17 02:30:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1237,2026-10-17 02:35:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1238,2026-10-17 02:40:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1239,2026-10-17 02:45:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1240,2026-10-17 02:50:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1241,2026-10-17 02:55:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1242,2026-10-17 07:45:11,h.boyd,192.0.2.10,Portal,Success,Passed
S1243,2026-10-17 07:48:59,l.ferris,198.51.100.31,Portal,Wrong password,
S1244,2026-10-17 07:49:24,l.ferris,198.51.100.31,Portal,Wrong password,
S1245,2026-10-17 07:49:49,l.ferris,198.51.100.31,Portal,Success,Passed
S1246,2026-10-17 08:08:40,u.keane,192.0.2.10,Portal,Success,Passed
S1247,2026-10-17 10:09:11,h.boyd,192.0.2.10,Files,Success,Passed
S1248,2026-10-17 11:40:49,l.ferris,198.51.100.31,Files,Success,Passed
S1249,2026-10-18 02:30:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1250,2026-10-18 02:35:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1251,2026-10-18 02:40:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1252,2026-10-18 02:45:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1253,2026-10-18 02:50:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1254,2026-10-18 02:55:00,svc-backup,192.0.2.25,Backup,Wrong password,
S1255,2026-10-18 07:32:49,n.grady,192.0.2.10,Portal,Success,Not set up
S1256,2026-10-18 08:17:41,v.moss,192.0.2.10,Portal,Success,Passed
S1257,2026-10-18 08:20:59,i.salas,192.0.2.10,Portal,Success,Passed
S1258,2026-10-18 08:33:30,m.ortiz,192.0.2.10,Portal,Success,Passed
S1259,2026-10-18 08:43:35,c.osei,198.51.100.22,Portal,Success,Passed
S1260,2026-10-18 08:45:56,j.pike,198.51.100.29,Portal,Success,Passed
S1261,2026-10-18 08:58:54,u.keane,192.0.2.10,Portal,Success,Passed
S1262,2026-10-18 11:31:49,n.grady,192.0.2.10,Files,Success,Not set up
S1263,2026-10-18 12:37:54,u.keane,192.0.2.10,Files,Success,Passed
S1264,2026-10-18 13:45:59,i.salas,192.0.2.10,Files,Success,Passed
S1265,2026-10-18 14:09:30,m.ortiz,192.0.2.10,Files,Success,Passed`;

const INCIDENT_CSV = `report_id,event_id,time,unit,type
R2001,E301,2026-07-07 05:59,D,Fight
R2002,E301,2026-07-07 05:59,D,Fight
R2003,E302,2026-07-07 18:12,D,Fight
R2004,E303,2026-07-09 16:59,B,Fight
R2005,E304,2026-07-09 18:51,C,Fight
R2006,E304,2026-07-09 18:51,C,Fight
R2007,E305,2026-07-11 00:15,B,Refusal
R2008,E306,2026-07-11 23:33,E,Fight
R2009,E307,2026-07-16 09:25,A,Refusal
R2010,E308,2026-07-16 15:49,F,Refusal
R2011,E308,2026-07-16 15:49,F,Refusal
R2012,E309,2026-07-17 18:01,A,Property damage
R2013,E310,2026-07-18 20:14,C,Fight
R2014,E310,2026-07-18 20:14,C,Fight
R2015,E311,2026-07-19 19:31,E,Refusal
R2016,E312,2026-07-22 19:22,D,Fight
R2017,E312,2026-07-22 19:22,D,Fight
R2018,E313,2026-07-22 19:58,E,Fight
R2019,E314,2026-07-24 17:03,E,Contraband
R2020,E315,2026-07-24 18:43,C,Fight
R2021,E315,2026-07-24 18:43,C,Fight
R2022,E316,2026-07-24 22:04,F,Refusal
R2023,E317,2026-07-26 17:51,E,Contraband
R2024,E317,2026-07-26 17:51,E,Contraband
R2025,E318,2026-07-26 18:32,C,Contraband
R2026,E318,2026-07-26 18:32,C,Contraband
R2027,E319,2026-07-27 01:12,C,Fight
R2028,E320,2026-07-28 17:04,A,Refusal
R2029,E320,2026-07-28 17:04,A,Refusal
R2030,E321,2026-07-28 19:01,A,Contraband
R2031,E322,2026-07-29 10:49,C,Fight
R2032,E323,2026-07-31 14:15,E,Refusal
R2033,E324,2026-08-02 13:47,C,Property damage
R2034,E324,2026-08-02 13:47,C,Property damage
R2035,E325,2026-08-04 17:12,E,Fight
R2036,E326,2026-08-04 17:50,B,Contraband
R2037,E327,2026-08-07 13:15,A,Fight
R2038,E328,2026-08-08 08:41,C,Fight
R2039,E329,2026-08-08 19:22,A,Threat
R2040,E330,2026-08-09 08:26,B,Fight
R2041,E331,2026-08-09 11:33,C,Property damage
R2042,E332,2026-08-09 17:58,B,Refusal
R2043,E333,2026-08-10 17:24,D,Fight
R2044,E334,2026-08-11 10:33,B,Fight
R2045,E335,2026-08-11 17:24,C,Property damage
R2046,E336,2026-08-11 21:22,F,Fight
R2047,E337,2026-08-14 17:14,E,Fight
R2048,E338,2026-08-14 17:22,C,Refusal
R2049,E338,2026-08-14 17:22,C,Refusal
R2050,E339,2026-08-15 17:51,D,Fight
R2051,E339,2026-08-15 17:51,D,Fight
R2052,E340,2026-08-15 19:21,D,Refusal
R2053,E341,2026-08-17 04:55,B,Contraband
R2054,E342,2026-08-18 05:24,D,Fight
R2055,E343,2026-08-18 18:22,E,Contraband
R2056,E344,2026-08-18 19:12,D,Property damage
R2057,E345,2026-08-20 18:47,C,Property damage
R2058,E346,2026-08-21 21:09,D,Fight
R2059,E347,2026-08-22 17:26,E,Property damage
R2060,E347,2026-08-22 17:26,E,Property damage
R2061,E348,2026-08-22 17:40,B,Refusal
R2062,E349,2026-08-23 10:50,C,Fight
R2063,E349,2026-08-23 10:50,C,Fight
R2064,E350,2026-08-23 10:55,E,Contraband
R2065,E351,2026-08-25 08:32,C,Contraband
R2066,E351,2026-08-25 08:32,C,Contraband
R2067,E352,2026-08-25 17:33,C,Refusal
R2068,E353,2026-08-25 18:37,C,Fight
R2069,E353,2026-08-25 18:37,C,Fight
R2070,E354,2026-08-26 16:52,C,Property damage
R2071,E354,2026-08-26 16:52,C,Property damage
R2072,E355,2026-08-28 19:57,C,Contraband
R2073,E356,2026-08-29 02:02,A,Contraband
R2074,E357,2026-08-29 11:28,A,Fight
R2075,E358,2026-08-29 14:39,C,Refusal
R2076,E358,2026-08-29 14:39,C,Refusal
R2077,E359,2026-08-29 18:35,D,Contraband
R2078,E360,2026-08-30 03:37,B,Fight
R2079,E361,2026-08-30 10:18,C,Fight
R2080,E362,2026-08-30 19:19,E,Fight
R2081,E363,2026-08-31 12:57,B,Refusal
R2082,E364,2026-08-31 18:47,D,Fight
R2083,E365,2026-09-02 11:50,C,Property damage
R2084,E366,2026-09-02 18:08,E,Threat
R2085,E367,2026-09-04 12:44,B,Threat
R2086,E368,2026-09-04 17:40,D,Fight
R2087,E369,2026-09-05 18:09,E,Refusal
R2088,E370,2026-09-06 17:11,C,Fight
R2089,E370,2026-09-06 17:11,C,Fight
R2090,E371,2026-09-06 21:48,C,Property damage
R2091,E372,2026-09-07 07:34,C,Fight
R2092,E372,2026-09-07 07:34,C,Fight
R2093,E372,2026-09-07 07:34,C,Fight
R2094,E373,2026-09-07 08:02,C,Contraband
R2095,E373,2026-09-07 08:02,C,Contraband
R2096,E374,2026-09-11 16:42,A,Contraband
R2097,E375,2026-09-13 17:01,A,Refusal
R2098,E375,2026-09-13 17:01,A,Refusal
R2099,E376,2026-09-13 21:31,C,Refusal
R2100,E376,2026-09-13 21:31,C,Refusal
R2101,E377,2026-09-14 09:23,B,Fight
R2102,E378,2026-09-14 10:24,E,Contraband
R2103,E379,2026-09-15 19:50,E,Property damage
R2104,E380,2026-09-16 05:39,B,Refusal
R2105,E381,2026-09-17 10:52,A,Fight
R2106,E382,2026-09-19 07:40,D,Contraband
R2107,E383,2026-09-20 20:29,E,Fight
R2108,E384,2026-09-22 21:22,E,Property damage
R2109,E385,2026-09-23 00:09,A,Threat
R2110,E386,2026-09-23 13:35,A,Fight
R2111,E387,2026-09-24 20:19,C,Fight
R2112,E387,2026-09-24 20:19,C,Fight
R2113,E388,2026-09-25 14:46,A,Fight
R2114,E389,2026-09-25 18:59,C,Contraband
R2115,E389,2026-09-25 18:59,C,Contraband
R2116,E390,2026-09-26 16:51,A,Contraband
R2117,E391,2026-09-27 17:47,D,Property damage`;

// Average number of people housed in each unit over the 84 days.
const UNIT_POPULATION = { A: 62, B: 58, C: 118, D: 64, E: 34, F: 24 };
