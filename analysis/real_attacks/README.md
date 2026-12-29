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
