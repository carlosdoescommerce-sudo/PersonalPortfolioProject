"use strict";

// One finished answer per case, written the way a brief to that supervisor
// could read. Other wording is fine if the records support it.
// ratings: [reliability, credibility, reason], one per record.
// marks: one row per record, one letter per explanation. C fits, N says nothing, I conflicts.
const WORKED = {
  payment: {
    ratings: [
      ["F", 3, "No history to judge him by. The ledger backs the single $80 payment. Nothing else backs the pressure."],
      ["B", 1, "System record with a control total. Vela gave the same amount before anyone showed him a receipt."],
      ["C", 5, "The desk added two images together. The ledger shows one posting, so the $160 total is wrong."],
      ["B", 2, "Shows its method and the journal number. It checks the same posting as the ledger, so it isn’t a second source for the amount."],
      ["F", 2, "No history to judge him by. He keeps to what he saw, and the meal slip puts him there."],
      ["F", 3, "Same person as the first interview. The payment count fits the ledger. The two conversations are only his word."],
      ["B", 2, "Routine account record. It names the holder, not the person who used the account."],
      ["B", 2, "Signed at the time by the detail supervisor. It shows Pike was working, nothing about what he heard."],
      ["F", 3, "He has a reason to call it repayment and nothing in writing. He admits the credit, which fits the ledger."]
    ],
    marks: ["ICI", "ICC", "CNN", "ICC", "NCN", "ICN", "NNN", "NNN", "IIC"],
    findings: [
      { kind: "fact", text: "One transfer of $80 moved from Vela’s account to Account B at 17:42 on 12 November.", likelihood: "", conf: "High", sources: [2, 4, 1, 9], limit: "The ledger search covered posted transfers on one date. Pending items and other dates were not searched." },
      { kind: "judgment", text: "There is a roughly even chance that Vela paid because he was pressured rather than to repay a debt.", likelihood: "roughly even chance", conf: "Low", sources: [1, 5, 9], limit: "Only Vela and Doran describe the reason, and they disagree. Pike saw that Vela was upset but heard no demand." },
      { kind: "fact", text: "No record identifies who made a demand, or shows who used Account B.", likelihood: "", conf: "High", sources: [1, 5, 6, 7], limit: "No login history was requested, so the records may simply be incomplete." }
    ],
    brief: {
      bottom: "Tell the afternoon watch that $80 moved, not $160. The handover counted both sides of one entry. Vela says he was pressured and Doran says it was a debt. The records don’t settle which is true.",
      alternative: "The money repaid a debt, as Doran says. He has nothing in writing, and Vela described feeling he couldn’t refuse.",
      gap: "Did anyone else hear either of the two conversations Vela describes?",
      next: "Correct the handover to $80. Ask housing to consider Vela’s safety while the claim is open. Interview people who were near him before 17:42. Request the login history for Account B. Describe Doran as the account holder, not as a suspect."
    }
  },
  handoff: {
    ratings: [
      ["B", 2, "Entered two minutes after departure and signed by the releasing officer."],
      ["B", 1, "Frost wrote the time with Arden in front of her. Arden and Penn both place him at the counter."],
      ["C", 5, "An automatic copy of a location field. It names no observer, and two hospital records put Arden elsewhere."],
      ["B", 2, "Signed form. Penn identified her signature. The exact time comes from the form alone."],
      ["C", 4, "The arithmetic is right but compares two times that don’t belong together. The reviewer hadn’t opened the form."],
      ["B", 2, "Matches the ticket across three records and says what is still missing."],
      ["F", 2, "No history to judge him by. He gives the order of events and says he can’t give times."],
      ["B", 2, "Taken from the system’s own history. It shows the field changed at 23:44, after the snapshot."],
      ["B", 2, "Describes only what she did, and says she can’t speak to the trip or the clock."]
    ],
    marks: ["ICN", "ICI", "ICC", "ICI", "NCC", "ICI", "ICI", "ICI", "ICI"],
    findings: [
      { kind: "fact", text: "Arden left at 22:48, reached the hospital counter at 23:16 and was signed for at 23:21.", likelihood: "", conf: "High", sources: [1, 2, 4, 9], limit: "The signature time comes from the form. Penn recognized her signature but gave no clock reading." },
      { kind: "judgment", text: "The 23:30 roster entry is almost certainly an old location, not a sighting.", likelihood: "almost certain", conf: "High", sources: [2, 3, 4, 8], limit: "The roster names no observer, so this rests on the change history and the hospital records." },
      { kind: "fact", text: "No record covers the five minutes between arrival and signature.", likelihood: "", conf: "High", sources: [2, 4, 6, 9], limit: "This is a gap in the paperwork. It isn’t evidence that anything went wrong." }
    ],
    brief: {
      bottom: "Arden was at the hospital from 23:16 and was signed for at 23:21. The 42 minutes compare an out-of-date roster with a filing stamp. They say nothing about where he was.",
      alternative: "Someone saw Arden in housing at 23:30. The roster names no observer, and Frost and Penn both dealt with him at the hospital before then.",
      gap: "Who stayed with Arden between 23:16 and 23:21?",
      next: "Close the 42 minute exception. Ask the transport officers to write down who was with Arden until the signature. Ask records to show the time a location was last changed on the roster."
    }
  },
  radio: {
    ratings: [
      ["B", 4, "Corin says she copied 417 from the cabinet card and never read the plate."],
      ["B", 2, "Read from the metal plate, and the clerk recorded the mismatch with the card. The morning count later found 471."],
      ["B", 2, "A physical count by plate. It didn’t include the repair shop."],
      ["B", 1, "Plate checked at pickup. Rusk read the same number on the bench the next morning."],
      ["C", 4, "Marked preliminary, and written before the repair receipt arrived. Serrin’s name came from a towel slip."],
      ["B", 2, "She explains her own mistake plainly, which counts against her interest."],
      ["F", 2, "No history to judge him by. The initialed slip and Corin both back the towel delivery."],
      ["B", 3, "Good for the laundry task. The counter time was copied from the slip, so it adds no second sighting."],
      ["B", 1, "Read from the device itself, and it matches the pickup receipt."]
    ],
    marks: ["CCN", "ICI", "CCN", "ICI", "CNN", "NCI", "NNI", "NNN", "ICI"],
    findings: [
      { kind: "fact", text: "Radio 417 was on the repair bench at 09:35 on 21 November.", likelihood: "", conf: "High", sources: [4, 9], limit: "The site return box on tag M6 is unsigned, so 417 has not come back." },
      { kind: "fact", text: "Radio 471 was in cabinet slot 7 at 06:10 on 21 November.", likelihood: "", conf: "High", sources: [2, 3], limit: "The return slip didn’t record which slot it went into." },
      { kind: "judgment", text: "Evening watch was very likely handed 471, not 417.", likelihood: "very likely", conf: "Moderate", sources: [1, 2, 4, 6], limit: "Nobody read the plate at the evening issue. The same loan ticket came back with 471." },
      { kind: "fact", text: "No record describes Serrin handling a radio.", likelihood: "", conf: "High", sources: [5, 6, 7], limit: "The records describe one delivery at the counter, not the whole evening." }
    ],
    brief: {
      bottom: "No radio is missing. 417 is at the repair shop and 471 is in slot 7. The issue book says 417 because the number was copied from a cabinet card.",
      alternative: "417 was issued and lost. That would need it back from repair before 17:55, and the return box is unsigned.",
      gap: "Did anyone read the plate when evening watch signed for the radio?",
      next: "Close the loss report. Correct loan L9 to show 471 was returned. Have the issuing clerk read the plate, not the card. Take Serrin’s name out of the loss referral."
    }
  },
  request: {
    ratings: [
      ["B", 2, "Stamped copy with the inmate’s own words and the language she chose."],
      ["B", 3, "Accurate about what the desk did. The dashboard reads it as delivery, and that field is empty."],
      ["B", 2, "Shows a reply was prepared, in English. It shows nothing about delivery."],
      ["B", 2, "The clerk handled the sealed envelope and logged it the same day."],
      ["B", 1, "North watched Tovar sign. Tovar’s signature and her later visit both agree."],
      ["B", 2, "Explains how the dashboard counts. Lane didn’t see the delivery."],
      ["B", 2, "System record of the change. It gives a reason for the return, not proof of it."],
      ["B", 2, "Shows a batch left the desk at 09:10. There is no signature for each person."],
      ["B", 2, "Lund checked the booking number and handed over the copy himself."]
    ],
    marks: ["NNN", "ICN", "NCN", "ICI", "ICI", "ICN", "NCN", "ICN", "ICI"],
    findings: [
      { kind: "fact", text: "A reply was prepared by 08:30 on 16 November, left dispatch at 09:10 and came back sealed on 17 November.", likelihood: "", conf: "High", sources: [3, 8, 4], limit: "The dispatch list covers a batch and has no signature from each person." },
      { kind: "fact", text: "Tovar signed for the answer at 08:40 on 19 November and collected the document at 11:05.", likelihood: "", conf: "High", sources: [5, 9], limit: "The two times answer different questions: when she was told, and when she had the paper." },
      { kind: "judgment", text: "Tovar very likely had no answer before 19 November.", likelihood: "very likely", conf: "Moderate", sources: [4, 5, 9], limit: "That she heard nothing earlier is her own account. A spoken reply would not show in these records." }
    ],
    brief: {
      bottom: "Tovar got her answer on 19 November, almost four days after she asked. The dashboard says the next morning because it counts the desk closing the request.",
      alternative: "Someone answered her in person earlier. No record mentions it, and the written reply came back unopened.",
      gap: "Did anyone speak to Tovar about the request before 19 November?",
      next: "Count a request as answered when the inmate signs for it. Check the current housing assignment before dispatch. Send the reply in the language the inmate chose. This one asked for Spanish and got English."
    }
  }
};

if (typeof module !== "undefined") module.exports = WORKED;
