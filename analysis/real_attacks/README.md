# Real attack test: the plan

Written before the final recordings were opened, and committed with the rules, so the history shows the order.

**Question.** Do detection rules written for one set of attacks still work on attacks recorded by somebody else?

**Practice set.** 114 Windows recordings from OTRF Security-Datasets (MIT license), one attack each. Rules were written and tuned on these.
Three normal computers were used to remove false alarms: win7-x86, win10-client and win2022-evtx, from the Nextron evtx-baseline (Apache 2.0).

**Final set.** EVTX-ATTACK-SAMPLES by Samir Bousseaden (GPL 3.0), recorded by a different person. Not opened until the rules were fixed.
Four other normal computers are held back too: win11-client, win11-client-2023, win2022-ad and win2022-0-20348-azure.

**Fixed before looking.**

1. One recording is one attack. It counts as caught if at least one medium or high rule fires.
2. Rules about a cleared log never count. In the practice set they fired on 26 of 114 recordings because the person recording cleared the log first. That is the setup, not the attack.
3. A stricter score is also reported: a rule that fired has to name the same tactic as the recording's folder.
4. Recordings with none of the log types that the rules read are listed and still count as missed.
5. Noise is the number of medium and high alerts on the four normal computers that were held back.
6. The same steps are applied to the six older rules on this site and to the public SigmaHQ rules for Windows, at medium and above and at high and above.
7. Ranges are 95% Wilson intervals. The two rule sets are compared recording by recording with McNemar's exact test.
8. No rule changes after this point. Fixes that the final set suggests are listed, not applied.

# Round two: the plan

Written after the final set was scored, and before the third set was opened.

**What the final set showed.** The 42 rules caught 98 of 114 practice recordings (86%) and 105 of 278 final recordings (38%).
On the four normal computers they raised 7,868 alerts. Two programs, Process Explorer and an antivirus installer, caused 6,128 of them.
The public rules went from 98 of 114 to 186 of 278.

**What changed.** The first two sets are both practice now. Rules became 65: wider where they copied one tool's habits, quieter where normal software set them off.
A rule that matched attack tools by file name was cut back, because it only recognized the lab's own file names.

**Third set.** Splunk attack_data (Apache 2.0), a third author. One recording is one folder under `datasets/attack_techniques`
that has a `windows-sysmon.log` of 20 MB or less. All Windows logs of 20 MB or less in that folder are read, if they are in XML.

**Fixed before looking.**

1. Steps 1, 2, 4, 6, 7 and 8 above stay the same.
2. These folders are named by technique, so the stricter score is a rule that names the same technique, ignoring the part after the dot.
3. These recordings come from working lab machines with their own background activity. A rule that fires in more than a quarter of the recordings is reacting to the lab and earns no credit. This applies to every rule set.
4. The normal computers were all used by now, so noise in this round is a best case, not a test.

# Changes after scoring

Nothing in any rule's detection logic changed after the plan it was scored under. Two things around it did.

1. **Technique numbers.** ATT&CK 19 renumbered several techniques in April 2026. T1562.002, T1562.004 and T1070.001 became T1685.001, T1686.003 and T1685.005.
   Five rules in each round had old numbers in their tags and now have the new ones.
2. **The stricter score in the third set.** Its folders are named with the old numbers, while the public rules already use the new ones, so correct answers were marked wrong.
   Both numberings are now accepted, for every rule set. Before: 32 of 150 for round two and 80 for the public rules. After: 33 and 86.

# Results

Recordings caught by at least one medium or high rule, with 95% Wilson intervals. **Bold** marks recordings the rules had never seen.

| Rules | Practice, 114 | Second, 278 | Third, 150 |
| --- | --- | --- | --- |
| Six older rules | **26 (23%)** | **0 (0%)** | **37 (25%)** |
| Round one, 42 rules | 98 (86%, 78 to 91) | **105 (38%, 32 to 44)** | **87 (58%, 50 to 66)** |
| Round two, 65 rules | 102 (89%, 82 to 94) | 165 (59%, 53 to 65) | **97 (65%, 57 to 72)** |
| Public SigmaHQ rules, 2,340 | 98 (86%, 78 to 91) | 186 (67%, 61 to 72) | 124 (83%, 76 to 88) |

**How much the noise limit matters.** Two round-two rules fired in 37 and 34 of the 150 third-set recordings, just under the limit of 37.5.
A limit of 30 would take round two from 97 to 81 (54%) and round one from 87 to 71 (47%). The public rules would stay at 124.
