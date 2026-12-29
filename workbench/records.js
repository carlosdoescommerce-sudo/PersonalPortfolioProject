"use strict";

// Every record in the four training cases. All people, places and events are fictional.
// event: when it happened. filed: when it reached the case file.
// cites: earlier records it used (by number). origins: who or what its information first came from.
// names: what the link chart looks for in the text of each record.
const CASE_FILES = {
  "payment": {
    "name": "The commissary payment",
    "type": "Financial intelligence",
    "owner": "Lt. Nia Bell",
    "recipient": "Lt. Nia Bell, housing supervisor",
    "due": "2026-11-13T14:00",
    "background": "Inmate Elias Vela reported an $80 payment. By morning watch, two receipt images had become a $160 entry. Finance traced the posting, Officer Ward interviewed the receiving account holder, and Lt. Bell now has two different explanations for the same transfer.",
    "task": "How much money changed hands? What evidence supports Vela’s report that he felt pressured, and does any source identify who made the demand?",
    "deliver": "Give Bell a supported dollar amount. Compare Vela’s explanation with Doran’s and say precisely what Pike can corroborate.",
    "gaps": [
      "Do the two receipts carry different journal numbers?",
      "Who heard a demand directly, and who learned about it afterward?",
      "Is there anything in writing from before the transfer?"
    ],
    "people": [
      {
        "name": "Elias Vela",
        "role": "Inmate · reporting party · Booking 260184",
        "note": "Housing B. Requested the initial private interview and later clarified his account. Match the booking number on his interview cover to the payer entry before counting receipts."
      },
      {
        "name": "Damon Pike",
        "role": "Inmate · witness · Booking 260217",
        "note": "Housing B. Listed as an evening meal worker. He was near Vela after dinner; his assignment alone does not establish what he could hear."
      },
      {
        "name": "Micah Doran",
        "role": "Inmate · registered account holder · Booking 260193",
        "note": "Named in the account directory as the registered recipient. His own statement is filed separately from Vela’s. Compare the two accounts of why the money moved."
      }
    ],
    "exhibit": {
      "record": 2,
      "also": [],
      "label": "Ledger detail",
      "title": "Journal 41",
      "rows": [
        [
          "17:42  /  PAYER DEBIT",
          "$80.00"
        ],
        [
          "17:42  /  RECIPIENT CREDIT",
          "$80.00"
        ]
      ],
      "note": "Check the journal number before counting these as separate transactions."
    },
    "records": [
      {
        "type": "Interview",
        "title": "Intake interview",
        "event": "2026-11-12T18:35",
        "filed": "2026-11-12T19:05",
        "author": "Officer Ada Finch",
        "body": "Interview cover: Elias Vela / inmate booking 260184.\nFinch: Tell me what you personally remember.\nVela: I sent eighty once. I was told there was a balance I needed to settle. I thought saying no was going to cause trouble for me.\nFinch: Did you see who used the receiving account?\nVela: No. I recognized the account name on my screen. I never saw who was on the other end.\nInterview note: Finch did not show Vela a receipt during this interview.",
        "index": [
          "Elias Vela · Inmate booking 260184."
        ],
        "supports": "Vela recalls one $80 payment and says he felt pressured.",
        "limit": "Firsthand account of Vela’s experience. It does not identify the speaker or account operator.",
        "cites": [],
        "origins": [
          "Vela"
        ]
      },
      {
        "type": "Ledger",
        "title": "Posted ledger",
        "event": "2026-11-12T17:42",
        "filed": "2026-11-13T08:10",
        "author": "Finance desk",
        "body": "Payer account: Elias Vela / inmate booking 260184.\nSearch scope: posted transfers from Vela’s account on 12 November.\n17:42 | Journal 41 | Vela | debit $80.00\n17:42 | Journal 41 | Account B | credit $80.00\nControl total: one journal, two accounting lines. No second posted debit appears in the export. Pending items and previous dates are excluded.",
        "index": [
          "Elias Vela · Inmate booking 260184."
        ],
        "supports": "One journal contains an $80 debit and a matching credit.",
        "limit": "The ledger documents the posting. It does not explain why Vela sent the money.",
        "cites": [],
        "origins": [
          "Journal 41 posting"
        ]
      },
      {
        "type": "Memo",
        "title": "Morning handover",
        "event": "2026-11-13T06:45",
        "filed": "2026-11-13T07:00",
        "author": "Watch desk",
        "body": "Turnover entry: Two $80 confirmations attached. Entered total: $160. Vela reports being pressured.\nAttachments: payment sent, payer copy; payment received, recipient copy.\nAuthor’s note: I entered the total from the two images in the referral. I did not interview Vela or search the ledger.",
        "index": [
          "Elias Vela · Inmate booking 260184."
        ],
        "supports": "Watch staff added the amounts displayed on both receipt copies.",
        "limit": "The allegation came from intake. The total was the watch author’s calculation.",
        "cites": [
          1
        ],
        "origins": [
          "Vela",
          "Journal 41 posting"
        ]
      },
      {
        "type": "Ledger",
        "title": "Receipt reconciliation",
        "event": "2026-11-13T09:20",
        "filed": "2026-11-13T09:40",
        "author": "Finance reviewer Ren Shaw",
        "body": "Payer image: sent $80 / 17:42 / journal 41.\nRecipient image: received $80 / 17:42 / journal 41.\nBoth images match opposite sides of one posting. Neither shows another journal number. The review did not cover other dates or informal exchanges.",
        "index": [
          "Elias Vela · Inmate booking 260184."
        ],
        "supports": "Both receipts match Journal 41.",
        "limit": "This review reconciles the receipts using the same posting as the ledger.",
        "cites": [
          2,
          3
        ],
        "origins": [
          "Journal 41 posting"
        ]
      },
      {
        "type": "Interview",
        "title": "Separate witness interview",
        "event": "2026-11-12T18:10",
        "filed": "2026-11-13T10:25",
        "author": "Officer Lena Ward",
        "body": "Pike: Vela stayed at the table after dinner. His hands were shaking. I offered to get somebody and he said no.\nWard: Did you hear anyone demand money?\nPike: No. I heard about eighty dollars this morning when people were talking about the turnover. I didn’t know an amount last night.",
        "index": [
          "Elias Vela · Inmate booking 260184.",
          "Damon Pike · Inmate booking 260217."
        ],
        "supports": "Pike personally observed Vela after dinner. He learned the amount the next day.",
        "limit": "Pike independently describes Vela’s behavior. He did not witness a demand.",
        "cites": [
          3
        ],
        "origins": [
          "Pike"
        ]
      },
      {
        "type": "Interview",
        "title": "Inmate clarification",
        "event": "2026-11-13T11:15",
        "filed": "2026-11-13T11:35",
        "author": "Officer Ada Finch",
        "body": "Finch: The turnover says two payments. What happened twice?\nVela: Two conversations. One payment. I saw the confirmation on my screen once.\nFinch: Had you seen the receiver’s copy before today?\nVela: No. And I can’t say Doran was the one using that account.",
        "index": [
          "Elias Vela · Inmate booking 260184.",
          "Micah Doran · Inmate booking 260193."
        ],
        "supports": "Vela recalls two conversations and one payment.",
        "limit": "A second interview with the same person is not a second witness.",
        "cites": [
          1
        ],
        "origins": [
          "Vela"
        ]
      },
      {
        "type": "Register",
        "title": "Account directory extract",
        "event": "2026-11-13T11:45",
        "filed": "2026-11-13T11:52",
        "author": "Accounts clerk",
        "body": "Account B | registered holder: inmate Micah Doran | active on business date 12 Nov.\nFields requested: account label and registered holder.\nThe directory does not record who was present at a terminal. No login history, reply from Doran, or firsthand identification accompanied this extract.",
        "index": [
          "Micah Doran · Inmate booking 260193."
        ],
        "supports": "Doran is the registered holder of Account B.",
        "limit": "Registration alone does not establish use, knowledge or involvement.",
        "cites": [],
        "origins": [
          "Account directory"
        ]
      },
      {
        "type": "Register",
        "title": "Meal detail closeout",
        "event": "2026-11-12T18:02",
        "filed": "2026-11-13T12:08",
        "author": "Food service clerk",
        "body": "Evening meal return / 12 Nov. Detail worker: Damon Pike, booking 260217. Tray count signed at 18:02. Supervisor’s entry: Pike remained to collect the last return from table four.\n\nClerk’s cover note: I supplied the slip because intake asked whether Pike was working that meal. Table assignments for the inmates who ate there were not recorded. No conversation appears on this form.",
        "index": [
          "Damon Pike · Inmate booking 260217."
        ],
        "supports": "The slip independently places Pike on the evening meal detail.",
        "limit": "It does not identify who sat at table four or verify what Pike heard.",
        "cites": [],
        "origins": [
          "Meal detail slip"
        ]
      },
      {
        "type": "Interview",
        "title": "Receiving account holder’s statement",
        "event": "2026-11-13T12:30",
        "filed": "2026-11-13T12:47",
        "author": "Officer Lena Ward",
        "body": "Doran, booking 260193: Vela told me the eighty was repayment. I saw the credit later. I did not see him enter the transfer.\n\nWard: Do you have anything from before the transfer showing the amount or an agreement?\n\nDoran: No. We didn’t write it down.\n\nInterview note: Doran was told which posting was being discussed. He was not shown Vela’s statement. He agreed the account was his; he disputed the reason Vela gave for the payment.",
        "index": [
          "Elias Vela · Inmate booking 260184.",
          "Micah Doran · Inmate booking 260193."
        ],
        "supports": "Doran acknowledges the credit and offers a different explanation.",
        "limit": "His interview is evidence of his account, not independent proof of a debt.",
        "cites": [],
        "origins": [
          "Doran"
        ]
      }
    ],
    "theories": [
      "Two separate payments were made.",
      "One payment was made because Vela was pressured.",
      "One payment was made to repay a debt."
    ],
    "names": [
      [
        "Elias Vela",
        "Vela|260184"
      ],
      [
        "Damon Pike",
        "Pike|260217"
      ],
      [
        "Micah Doran",
        "Doran|260193"
      ],
      [
        "Account B",
        "Account B|account was his"
      ],
      [
        "Journal 41",
        "[Jj]ournal 41"
      ],
      [
        "$160 total",
        "\\$160"
      ],
      [
        "Turnover note",
        "[Tt]urnover"
      ]
    ]
  },
  "handoff": {
    "name": "The overnight handoff",
    "type": "Custody records review",
    "owner": "Sgt. Jonah Vale",
    "recipient": "Sgt. Jonah Vale, morning watch",
    "due": "2026-11-19T10:00",
    "background": "Hospital intake recorded inmate Miles Arden at the counter before a housing roster listed him as present in the unit. A morning notice flagged a 42-minute discrepancy. Sgt. Vale needs to know whether those 42 minutes describe Arden’s whereabouts or the way the paperwork was filed.",
    "task": "Reconstruct departure, hospital arrival and signed acceptance. What can you establish about the five minutes between arrival and acceptance?",
    "deliver": "Give the times of departure, arrival and acceptance. Explain the 42-minute exception and say whether the full five minutes at intake are accounted for.",
    "gaps": [
      "Does the roster identify anyone who physically counted Arden?",
      "Can any witness account for the whole interval before acceptance?"
    ],
    "people": [
      {
        "name": "Miles Arden",
        "role": "Inmate · subject of transfer · Booking 260308",
        "note": "Inmate on transfer ticket 62. The transport office used trip reference 8 on the paper ticket. That is a trip reference, not his booking number."
      },
      {
        "name": "Imani Frost",
        "role": "Receiving clerk · arrival witness",
        "note": "Frost saw Arden at the hospital intake counter and entered the arrival time. A different employee signed the acceptance receipt."
      },
      {
        "name": "Jonah Vale",
        "role": "Sergeant · requesting supervisor",
        "note": "Vale received the morning discrepancy notice. He wants to know which times represent observations and which came from a computer or filing action."
      }
    ],
    "exhibit": {
      "record": 4,
      "also": [],
      "label": "Transfer receipt detail",
      "title": "Ticket 62",
      "rows": [
        [
          "18 NOV  /  ACCEPTANCE",
          "23:21"
        ],
        [
          "19 NOV  /  INDEXED",
          "00:12"
        ]
      ],
      "note": "These boxes appear on the same form, but record different events."
    },
    "records": [
      {
        "type": "Register",
        "title": "Departure register",
        "event": "2026-11-18T22:48",
        "filed": "2026-11-18T22:50",
        "author": "Transport desk",
        "body": "Outbound register: inmate Miles Arden / reference 8 / ticket 62.\nDeparted 22:48. Releasing officer signed. Entry saved at 22:50.\nReceiving signature: separate transfer receipt. No hospital arrival time appears in this book.",
        "index": [
          "Miles Arden · Inmate booking 260308."
        ],
        "supports": "Departure is recorded at 22:48.",
        "limit": "The departure book cannot establish when the hospital accepted custody.",
        "cites": [],
        "origins": [
          "Transport desk"
        ]
      },
      {
        "type": "Register",
        "title": "Hospital arrival",
        "event": "2026-11-18T23:16",
        "filed": "2026-11-18T23:18",
        "author": "Imani Frost",
        "body": "23:16 | Arden, reference 8 | party at intake counter. Entry saved at 23:18.\nFrost: I wrote the arrival time while the party was at the counter. Another staff member handled the acceptance receipt. I did not sign that box and did not see when it was signed.",
        "index": [
          "Miles Arden · Inmate booking 260308."
        ],
        "supports": "Frost observed Arden’s arrival at 23:16.",
        "limit": "Arrival at the counter and signed acceptance are different events.",
        "cites": [],
        "origins": [
          "Frost"
        ]
      },
      {
        "type": "Ledger",
        "title": "Unit roster",
        "event": "2026-11-18T23:30",
        "filed": "2026-11-18T23:30",
        "author": "Scheduled roster export",
        "body": "Snapshot generated 23:30.\nMiles Arden / reference 8 / status: present in unit.\nObserver name: blank. Last physical sighting: blank.\nThe export reproduces the location field at run time. No count sheet or edit history accompanies the row.",
        "index": [
          "Miles Arden · Inmate booking 260308."
        ],
        "supports": "The system displayed Arden as present at 23:30.",
        "limit": "The row identifies no employee who physically observed Arden in housing.",
        "cites": [],
        "origins": [
          "Housing system field"
        ]
      },
      {
        "type": "Receipt",
        "title": "Signed receipt",
        "event": "2026-11-18T23:21",
        "filed": "2026-11-19T00:12",
        "author": "Records clerk",
        "body": "Ticket 62 / reference 8 / inmate Miles Arden.\nReceiving signature block: 18 November, 23:21. Receiving employee signed.\nDocument indexing box: 19 November, 00:12. Records clerk initialed.\nThe form contains no entries describing the five minutes preceding signature.",
        "index": [
          "Miles Arden · Inmate booking 260308."
        ],
        "supports": "The receiving employee signed at 23:21. Records indexed the form at 00:12.",
        "limit": "The signature documents acceptance. It is not a continuous observation log.",
        "cites": [],
        "origins": [
          "Penn",
          "Filing stamp"
        ]
      },
      {
        "type": "Memo",
        "title": "Morning exception",
        "event": "2026-11-19T06:05",
        "filed": "2026-11-19T06:20",
        "author": "Watch reviewer",
        "body": "Exception: 23:30 unit roster to 00:12 document index = 42 minutes. Please reconcile.\nReviewer: I copied the two displayed times. I had not opened the signed form. I did not see Arden in the unit that night.\nForwarded to Sgt. Jonah Vale for the morning watch.",
        "index": [
          "Miles Arden · Inmate booking 260308."
        ],
        "supports": "The 42 minutes compare the roster snapshot with a filing stamp.",
        "limit": "The reviewer did not witness Arden’s location or the transfer.",
        "cites": [
          3,
          4
        ],
        "origins": [
          "Housing system field",
          "Filing stamp"
        ]
      },
      {
        "type": "Memo",
        "title": "Records follow-up",
        "event": "2026-11-19T08:40",
        "filed": "2026-11-19T09:05",
        "author": "Records supervisor",
        "body": "To: Sgt. Jonah Vale | Subject: Ticket 62\nI matched reference 8 across departure, arrival and signed acceptance. The receiving employee signed at 23:21. The 00:12 entry is the filing time.\nI requested the roster change history. It has not arrived. At the time of this memo the packet contained no separate account of the five minutes after arrival.",
        "index": [
          "Miles Arden · Inmate booking 260308."
        ],
        "supports": "The ticket identifiers match. Roster edit history remains outstanding.",
        "limit": "This memo summarizes earlier documents and predates Arden’s interview.",
        "cites": [
          1,
          2,
          3,
          4
        ],
        "origins": [
          "Transport desk",
          "Frost",
          "Housing system field",
          "Penn",
          "Filing stamp"
        ]
      },
      {
        "type": "Interview",
        "title": "Arden’s account",
        "event": "2026-11-19T09:12",
        "filed": "2026-11-19T09:24",
        "author": "Officer Lena Ward",
        "body": "Arden: I remember stopping at the counter. The clerk asked my name. Someone signed a paper later.\nWard: Were you looking at a clock? Could you identify who held responsibility the whole time?\nArden: No to both. I remember the order. I couldn’t give you a number of minutes.\nWard recorded the statement without showing Arden the receipt.",
        "index": [
          "Miles Arden · Inmate booking 260308."
        ],
        "supports": "Arden recalls visiting the counter before the paperwork was signed.",
        "limit": "His account supports the sequence, not an exact time or continuous custody.",
        "cites": [],
        "origins": [
          "Arden"
        ]
      },
      {
        "type": "Register",
        "title": "Roster change history",
        "event": "2026-11-18T23:44",
        "filed": "2026-11-19T09:32",
        "author": "Records auditor",
        "body": "Audit extract / booking 260308 / trip reference 8.\n\n22:48 departure recorded in transport register.\n23:44 housing location field changed from unit to outside placement.\nOrigin of the 23:44 entry: records queue. Observation field: none.\n\nAuditor: I retrieved the field history requested in the records memo. The location had not been updated when the 23:30 snapshot ran. This extract contains no bedside or counter observations.",
        "index": [
          "Miles Arden · Inmate booking 260308."
        ],
        "supports": "The housing field was updated fourteen minutes after the roster snapshot.",
        "limit": "An update time explains the stale roster. It cannot assign custody minute by minute.",
        "cites": [
          1,
          3,
          6
        ],
        "origins": [
          "Housing system field",
          "Transport desk"
        ]
      },
      {
        "type": "Interview",
        "title": "Receiving employee’s clarification",
        "event": "2026-11-19T09:35",
        "filed": "2026-11-19T09:46",
        "author": "Officer Ada Finch",
        "body": "Receiving employee Mara Penn: The signature on ticket 62 is mine. I checked Arden’s name and booking 260308 against the ticket before I signed. I can speak to the acceptance, not his trip from housing.\n\nFinch: Did you watch him from the moment the party arrived at the counter?\n\nPenn: No. Frost received the party. I came to the counter to finish the acceptance.\n\nPenn identified her signature from the form. She did not give an independent clock reading.",
        "index": [
          "Miles Arden · Inmate booking 260308."
        ],
        "supports": "Penn identifies her signature and describes the identity check she performed.",
        "limit": "The receipt remains the source for the exact signature time.",
        "cites": [
          4
        ],
        "origins": [
          "Penn"
        ]
      }
    ],
    "theories": [
      "Someone saw Arden in housing at 23:30.",
      "The roster kept an old location while the paperwork caught up.",
      "Nobody could account for Arden for 42 minutes."
    ],
    "names": [
      [
        "Miles Arden",
        "Arden|260308"
      ],
      [
        "Ticket 62",
        "[Tt]icket 62"
      ],
      [
        "Imani Frost",
        "Frost"
      ],
      [
        "Mara Penn",
        "Penn"
      ],
      [
        "Jonah Vale",
        "Vale"
      ],
      [
        "Unit roster",
        "[Rr]oster|housing location"
      ],
      [
        "Signed receipt",
        "[Rr]eceipt|signed form|signature on ticket|signed acceptance"
      ],
      [
        "00:12 stamp",
        "00:12"
      ]
    ]
  },
  "radio": {
    "name": "The missing radio",
    "type": "Equipment accountability",
    "owner": "Lt. Amara Holt",
    "recipient": "Lt. Amara Holt, operations",
    "due": "2026-11-21T11:00",
    "background": "The morning count flagged a radio assigned to the evening watch. Inmate Jonah Serrin’s name appeared in the loss referral because he delivered towels near the equipment desk at turnover. Lt. Holt wants the last documented location of each radio and an explanation of why Serrin was named.",
    "task": "Where was each radio last physically identified? Does a source describe Serrin handling either device?",
    "deliver": "Report the latest verified location of each radio. Separate the copied serial, the plate checks and the reason Serrin appears in the referral.",
    "gaps": [
      "Which employee checked 417 after the pickup?",
      "Did anyone identify the radio by its plate at the evening issue?"
    ],
    "people": [
      {
        "name": "Jonah Serrin",
        "role": "Inmate · laundry detail witness · Booking 260271",
        "note": "Assigned to the laundry detail on 20 November. His work slip covers a delivery of twelve towels. The equipment desk used a separate signature line for loan L9."
      },
      {
        "name": "Nell Corin",
        "role": "Equipment clerk · issuing employee",
        "note": "Corin entered the evening issue from a cabinet card. The return clerk used the number stamped on the radio. Their records describe different ways of identifying a device."
      }
    ],
    "exhibit": {
      "record": 4,
      "also": [],
      "label": "Repair tag detail",
      "title": "Workshop tag M6",
      "rows": [
        [
          "PLATE CHECKED AT PICKUP",
          "417"
        ],
        [
          "RETURN TO SITE",
          "Not signed"
        ]
      ],
      "note": "Compare the plate on this receipt with the number copied from the cabinet card."
    },
    "records": [
      {
        "type": "Register",
        "title": "Shift issue book",
        "event": "2026-11-20T17:55",
        "filed": "2026-11-20T18:02",
        "author": "Nell Corin",
        "body": "17:55 / slot 4 / loan L9 / 417 issued to evening watch.\nCorin: I copied 417 from the slot card. I did not turn the device over to read its plate. Inmate Serrin delivered towels around turnover. His name is on the laundry slip, not the equipment loan signature line.",
        "index": [
          "Jonah Serrin · Inmate booking 260271."
        ],
        "supports": "Corin copied 417 from the slot card.",
        "limit": "The issue entry does not establish the serial of the physical radio.",
        "cites": [],
        "origins": [
          "Corin",
          "Cabinet card"
        ]
      },
      {
        "type": "Receipt",
        "title": "Return slip",
        "event": "2026-11-20T23:40",
        "filed": "2026-11-20T23:46",
        "author": "Return desk",
        "body": "Ticket L9: one portable radio, battery and clip returned.\nClerk: I read 471 from the metal plate while checking the clip. The accompanying slot card said 417. I recorded both numbers.\nThe cabinet placement box was not initialed.",
        "index": [],
        "supports": "The return clerk personally read 471 from the metal plate.",
        "limit": "The slip documents the return, not where the radio was subsequently shelved.",
        "cites": [],
        "origins": [
          "Return clerk"
        ]
      },
      {
        "type": "Register",
        "title": "Morning cabinet count",
        "event": "2026-11-21T06:10",
        "filed": "2026-11-21T06:20",
        "author": "Inventory clerk",
        "body": "Physical count by plate: slot 4 empty; slot 7 contains 471.\nNo plate ending 417 was found in this cabinet. The exception list flags 417 because the unit has an assigned slot. Offsite repair stock was outside this count.",
        "index": [],
        "supports": "471 was physically in slot 7. The clerk did not find 417 in the cabinet.",
        "limit": "The count did not cover the repair shop.",
        "cites": [],
        "origins": [
          "Inventory clerk"
        ]
      },
      {
        "type": "Receipt",
        "title": "Repair pickup receipt",
        "event": "2026-11-20T15:20",
        "filed": "2026-11-21T07:05",
        "author": "Repair contractor",
        "body": "Workshop tag M6 / one portable radio / plate ending 417 / speaker fault.\nTechnician initialed “plate checked at pickup.” Pickup time: 15:20, before evening issue. Site return box: empty. Local copy scanned the next morning. No current shop inventory accompanied the receipt.",
        "index": [],
        "supports": "The contractor signed for radio 417 at pickup.",
        "limit": "Pickup is the last documented physical check in this record, not proof of present location.",
        "cites": [],
        "origins": [
          "Repair technician"
        ]
      },
      {
        "type": "Memo",
        "title": "Loss notification",
        "event": "2026-11-21T06:40",
        "filed": "2026-11-21T06:45",
        "author": "Duty supervisor",
        "body": "Preliminary: 417 listed on L9; morning count says missing.\nSerrin’s name appears on a delivery slip from turnover. The slip was attached because it identifies one person present near the counter. No employee reported seeing him touch a radio. The repair copy had not yet been received.",
        "index": [
          "Jonah Serrin · Inmate booking 260271."
        ],
        "supports": "The referral names Serrin because of a separate delivery slip.",
        "limit": "Presence near the desk is not evidence of possession.",
        "cites": [
          1,
          3
        ],
        "origins": [
          "Corin",
          "Cabinet card",
          "Inventory clerk",
          "Laundry slip"
        ]
      },
      {
        "type": "Interview",
        "title": "Desk clerk follow-up",
        "event": "2026-11-21T08:10",
        "filed": "2026-11-21T08:25",
        "author": "Review officer",
        "body": "Corin: The cabinet cards stayed in place during the repair pickup. I can say where I copied 417 from. I cannot say I saw that plate at issue.\nI remember taking the towel slip from Serrin. I did not see him handling equipment.\nReview note: A current physical check of M6 was requested at 08:15. No reply is in the packet.",
        "index": [
          "Jonah Serrin · Inmate booking 260271."
        ],
        "supports": "Corin confirms using the card and receiving Serrin’s towel slip.",
        "limit": "She did not personally identify radio 417 at evening issue.",
        "cites": [
          1,
          4
        ],
        "origins": [
          "Corin",
          "Cabinet card"
        ]
      },
      {
        "type": "Interview",
        "title": "Laundry detail statement",
        "event": "2026-11-21T08:42",
        "filed": "2026-11-21T08:55",
        "author": "Officer Ada Finch",
        "body": "Serrin: My job was to take twelve towels to the counter and get the slip signed. Corin signed it. I remember hearing radio traffic, but I couldn’t tell you which radio it came from.\nAttached laundry copy: twelve towels delivered; Corin initials; time entered 17:51. No equipment serial or custody field appears on the slip.",
        "index": [
          "Jonah Serrin · Inmate booking 260271."
        ],
        "supports": "Serrin’s account and the initialed slip support the laundry delivery.",
        "limit": "Neither identifies which radio was present.",
        "cites": [],
        "origins": [
          "Serrin",
          "Laundry slip"
        ]
      },
      {
        "type": "Register",
        "title": "Evening work detail return",
        "event": "2026-11-20T18:04",
        "filed": "2026-11-21T09:10",
        "author": "Laundry lead Tess Orr",
        "body": "Laundry return / booking 260271 / Jonah Serrin. Twelve clean towels out; twelve accepted. Receiving initials: NC. Task closed at 18:04 when Serrin brought the initialed slip back.\n\nOrr: My initials close the laundry task. I stayed in laundry and did not watch the handoff at the equipment counter. The earlier delivery time was copied from the returned slip.",
        "index": [
          "Jonah Serrin · Inmate booking 260271."
        ],
        "supports": "Orr documents the completed laundry assignment and the slip coming back.",
        "limit": "The copied delivery time is not another independent sighting at the counter.",
        "cites": [
          7
        ],
        "origins": [
          "Orr",
          "Laundry slip"
        ]
      },
      {
        "type": "Register",
        "title": "Repair bench verification",
        "event": "2026-11-21T09:35",
        "filed": "2026-11-21T09:52",
        "author": "Workshop lead Emil Rusk",
        "body": "Bench check requested by operations. I went to the repair bench, turned over the unit attached to M6 and read 417 from the metal plate. Speaker repair incomplete. The site return box on M6 remains unsigned.\n\nRusk: I checked the device itself. I did not issue or count radios at North River and cannot identify the device handed to evening watch.",
        "index": [],
        "supports": "Rusk physically located 417 at the repair bench at 09:35.",
        "limit": "This updates the last sighting of 417. It does not identify the evening issue by itself.",
        "cites": [
          4
        ],
        "origins": [
          "Rusk"
        ]
      }
    ],
    "theories": [
      "Radio 417 was issued to evening watch and then lost.",
      "Evening watch was handed 471. Radio 417 was already at the repair shop.",
      "Someone near the counter, such as Serrin, took a radio."
    ],
    "names": [
      [
        "Radio 417",
        "\\b417\\b"
      ],
      [
        "Radio 471",
        "\\b471\\b"
      ],
      [
        "Loan L9",
        "\\bL9\\b"
      ],
      [
        "Repair tag M6",
        "\\bM6\\b"
      ],
      [
        "Jonah Serrin",
        "Serrin|260271"
      ],
      [
        "Nell Corin",
        "Corin|\\bNC\\b"
      ],
      [
        "Cabinet card",
        "slot card|cabinet card"
      ],
      [
        "Laundry slip",
        "laundry slip|delivery slip|towel slip|laundry copy|initialed slip"
      ]
    ]
  },
  "request": {
    "name": "The unanswered request",
    "type": "Inmate request review",
    "owner": "Sgt. Petra Lane",
    "recipient": "Sgt. Petra Lane, inmate services",
    "due": "2026-11-19T13:30",
    "background": "Inmate Lucía Tovar says she waited four days for an answer about her property receipt. The weekly dashboard counted her request as answered the next morning. Both accounts appear plausible until someone checks what the dashboard means by “answered.”",
    "task": "When was the response prepared, sent for delivery, returned and actually received? Which of those events answers Tovar’s complaint?",
    "deliver": "Tell Lane when the reply was prepared, dispatched and received, then when the actual document was collected. Which event should count as an answer?",
    "gaps": [
      "Is there an acknowledgment earlier than 19 November?",
      "Does the housing history record a delivery or only an assignment change?"
    ],
    "people": [
      {
        "name": "Lucía Tovar",
        "role": "Inmate · requester · Booking 260346",
        "note": "Filed a property request before her housing assignment changed. The request, the returned envelope and the signed collection slip refer to the same booking."
      },
      {
        "name": "Alma North",
        "role": "Bilingual inmate services clerk",
        "note": "North met with Tovar and witnessed the final receipt. She was not present when the property desk prepared the first envelope."
      }
    ],
    "exhibit": {
      "record": 5,
      "also": [
        2
      ],
      "label": "Acknowledgment detail",
      "title": "Property request",
      "rows": [
        [
          "16 NOV  /  DESK STATUS",
          "Closed"
        ],
        [
          "19 NOV  /  SIGNED RECEIPT",
          "08:40"
        ]
      ],
      "note": "The desk closure and the inmate’s signature answer different questions."
    },
    "records": [
      {
        "type": "Receipt",
        "title": "Inmate request stub",
        "event": "2026-11-15T14:05",
        "filed": "2026-11-15T14:10",
        "author": "Inmate services intake",
        "body": "Stamped inmate copy: Lucía Tovar / 15 Nov 14:05.\n“Necesito una copia del recibo de mis pertenencias.”\nIntake translation: “I need a copy of the receipt for my belongings.”\nPreferred written language: Spanish. Delivery and reply boxes are empty on this copy.",
        "index": [
          "Lucía Tovar · Inmate booking 260346."
        ],
        "supports": "Tovar submitted a property request in Spanish.",
        "limit": "The stub establishes intake, not a later reply or delivery.",
        "cites": [],
        "origins": [
          "Intake stamp"
        ]
      },
      {
        "type": "Ledger",
        "title": "Service history export",
        "event": "2026-11-16T08:31",
        "filed": "2026-11-19T09:00",
        "author": "Service system",
        "body": "15 Nov 14:10 created / 15:20 routed to property.\n16 Nov 08:30 reply attached / 08:31 marked closed: envelope in dispatch tray.\nDelivery acknowledgment field: empty.\nExport run on 19 Nov. “Closed” is a desk status, not a recipient signature field.",
        "index": [
          "Lucía Tovar · Inmate booking 260346."
        ],
        "supports": "The system closed the request when the envelope entered dispatch.",
        "limit": "The entry does not identify anyone who received the envelope.",
        "cites": [],
        "origins": [
          "Service system"
        ]
      },
      {
        "type": "Memo",
        "title": "Property desk reply",
        "event": "2026-11-16T08:30",
        "filed": "2026-11-16T08:30",
        "author": "Property clerk",
        "body": "Office copy to Lucía Tovar: Your receipt is available. Present the enclosed collection slip to inmate services.\nReply typed in English. Clerk initialed “prepared.” Addressee line copied from original request; current housing assignment not entered. No inmate signature or interpreter entry.",
        "index": [
          "Lucía Tovar · Inmate booking 260346."
        ],
        "supports": "An English reply was prepared on 16 November.",
        "limit": "An outgoing office copy cannot establish delivery.",
        "cites": [],
        "origins": [
          "Property clerk"
        ]
      },
      {
        "type": "Register",
        "title": "Dispatch return sheet",
        "event": "2026-11-17T11:20",
        "filed": "2026-11-17T11:35",
        "author": "Mail clerk",
        "body": "Sealed property envelope addressed to Tovar returned to inmate services. No current assignment on delivery line. Reference matches outgoing reply.\nMail clerk: I did not speak with Tovar. The services clerk accepted the envelope for rerouting.",
        "index": [
          "Lucía Tovar · Inmate booking 260346."
        ],
        "supports": "The identified envelope returned sealed.",
        "limit": "That does not rule out a separate oral response or another copy.",
        "cites": [],
        "origins": [
          "Mail clerk"
        ]
      },
      {
        "type": "Interview",
        "title": "Inmate services meeting",
        "event": "2026-11-19T08:40",
        "filed": "2026-11-19T08:55",
        "author": "Alma North",
        "body": "North: I read the response aloud in Spanish and handed Tovar the collection slip. She said this was the first answer she had received.\nReceipt line: “Copia recibida,” signed by Tovar at 08:40.\nNorth: I did not ask her to explain the collection process back to me.",
        "index": [
          "Lucía Tovar · Inmate booking 260346."
        ],
        "supports": "North witnessed delivery, and Tovar signed at 08:40.",
        "limit": "Direct evidence of this receipt. Earlier nonreceipt is Tovar’s own account.",
        "cites": [],
        "origins": [
          "North",
          "Tovar"
        ]
      },
      {
        "type": "Memo",
        "title": "Supervisor’s review note",
        "event": "2026-11-19T09:35",
        "filed": "2026-11-19T09:45",
        "author": "Petra Lane",
        "body": "The weekly report counted this as answered within one day. Its formula uses the closure field.\nBefore I amend the figure, identify the date supported for preparation and the earliest date supported for receipt. No earlier signed acknowledgment accompanied the file.",
        "index": [
          "Lucía Tovar · Inmate booking 260346."
        ],
        "supports": "The performance report used the closure date.",
        "limit": "The supervisor reviewed other records and did not witness the delivery.",
        "cites": [
          2,
          5
        ],
        "origins": [
          "Lane",
          "Service system"
        ]
      },
      {
        "type": "Register",
        "title": "Housing assignment history",
        "event": "2026-11-15T20:10",
        "filed": "2026-11-19T10:15",
        "author": "Housing records clerk",
        "body": "Assignment change for inmate Lucía Tovar: effective 15 Nov 20:10.\nThe intake copy shows the earlier assignment. The property desk reply did not list the new one. This extract records an administrative change only. It contains no mail-delivery event or acknowledgment.",
        "index": [
          "Lucía Tovar · Inmate booking 260346."
        ],
        "supports": "Tovar’s housing assignment changed between submission and preparation.",
        "limit": "This is a plausible explanation for the return, not proof of when she learned the answer.",
        "cites": [],
        "origins": [
          "Housing system field"
        ]
      },
      {
        "type": "Register",
        "title": "Dispatch batch manifest",
        "event": "2026-11-16T09:10",
        "filed": "2026-11-19T10:22",
        "author": "Dispatch clerk Ina Wren",
        "body": "Morning batch / property desk / 16 Nov. Envelope keyed to booking 260346 appears on the 09:10 dispatch list. Address field copied from the request stub. No individual delivery signature.\n\nWren: The batch total means the envelopes left our desk. We did not receive a signature for each addressee. I cannot say Tovar had this envelope in hand that morning.",
        "index": [
          "Lucía Tovar · Inmate booking 260346."
        ],
        "supports": "The manifest distinguishes dispatch at 09:10 from desk closure at 08:31.",
        "limit": "Dispatch proves the envelope left the desk, not that it reached Tovar.",
        "cites": [
          1
        ],
        "origins": [
          "Dispatch list"
        ]
      },
      {
        "type": "Interview",
        "title": "Property window follow-up",
        "event": "2026-11-19T11:05",
        "filed": "2026-11-19T11:19",
        "author": "Property clerk Theo Lund",
        "body": "Window record: Lucía Tovar, booking 260346, presented the collection slip and received a copy of her property receipt at 11:05.\n\nLund: I checked the booking number and handed her the copy. I did not deliver the earlier envelope.\n\nTovar: North explained the answer to me this morning. This is the first time I have had the property receipt itself.\n\nThe item released was a copy of the receipt. No personal property was released in this transaction.",
        "index": [
          "Lucía Tovar · Inmate booking 260346."
        ],
        "supports": "Tovar collected the document at 11:05 after the 08:40 services meeting.",
        "limit": "Receipt of the answer and collection of the requested document are separate events.",
        "cites": [],
        "origins": [
          "Lund",
          "Tovar"
        ]
      }
    ],
    "theories": [
      "Closing the request recorded a delivery.",
      "Staff prepared the reply quickly, but Tovar first got it on 19 November.",
      "Tovar got an answer earlier and did not say so."
    ],
    "names": [
      [
        "Lucía Tovar",
        "Tovar|260346"
      ],
      [
        "Alma North",
        "North\\b"
      ],
      [
        "Reply envelope",
        "[Ee]nvelope|[Rr]eply typed|reply attached"
      ],
      [
        "Property desk",
        "[Pp]roperty (desk|receipt|envelope)|routed to property"
      ],
      [
        "Closure field",
        "[Cc]los(ed|ure)"
      ],
      [
        "Collection slip",
        "collection slip"
      ],
      [
        "Housing change",
        "[Aa]ssignment"
      ]
    ]
  }
};

if (typeof module !== "undefined") module.exports = CASE_FILES;
