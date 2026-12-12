# Treasury Guard validation protocol

## Reproduce the simulation

Run node scripts/validation-review.mjs with Node 22. No API key, model, or network is needed. The frozen input is the original archive and both holdouts. No new parameters were fitted. Each UTC daily mark is assumed available at noon the next day, 36 hours after its label, the earliest scheduled collection. For a signal to qualify, its simulated collection must precede the crossing label. This is an optimistic upper bound on advance notice relative to the daily mark. It cannot establish when the underlying market first moved.

| Dataset | Original timely | Candidate timely | Original after seven stable days | Candidate after seven stable days | Rolling 30-day windows with no such onset |
|---|---:|---:|---:|---:|---:|
| Training | 4/19 | 5/19 | 4/12 | 4/12 | 1166/1432 |
| Later dates | 0/2 | 0/2 | 0/2 | 0/2 | 256/316 |
| Other assets | 23/85 | 23/85 | 16/44 | 11/44 | 642/1432 |

A stable day here means a valid mark at or above 0.98. Windows overlap and missing data can conceal events. These frequencies are descriptive, not probabilities for next month. Test duration alone cannot establish performance. Separately, 6,400 fixed-price payroll scenarios matched an independent closed-form check of first shortfall date and size. The checks share the same assumptions. They cannot validate actual obligations, future prices, settlement, or operator usefulness.

## Audit the forward run

Keep the existing generator and trial dates frozen. Save first observations only. Ignore its raw hits when reporting advance warning. Run node scripts/score-forward.mjs timestamps.json SEED.json PRIOR_FILES... with one file per day. Use a JSON object mapping collection date to first verified GitHub commit UTC timestamp of the exact record. Pass - if evidence is missing. Missing proofs cannot score a timely hit. Compare the original rule and the candidate on identical snapshots. The original is a reconstructed comparator. Neither score proves anyone received a warning. Report gaps, stale inputs, ambiguous timing and unfinished windows separately. Never backfill a missed run.

## Operator pilot, private and read-only

Recruit three independent treasury operators for a feasibility trial. Freeze this protocol before the first case. Participation is voluntary. Use a local session with redacted amounts and no credentials. Keep customer records outside Git and public dashboards.

1. Take the next ten consecutive eligible payment decisions per operator. Include ordinary payments and keep abstentions. Record why any were excluded. Use one currency and fixed recurring payroll for this version. Exclude cases with settlement dependencies or irregular obligations that the model cannot represent.
2. Before showing Treasury Guard, record the operator's usual assessment of whether the next payroll remains covered, their deadline, their intended action and elapsed time. Record eligible reserves, proposed spend, payroll, dates and source freshness locally.
3. Run the dashboard in shadow mode. Timestamp the result and record whether it arrived before the deadline. The operator retains control. Do not move money for the test.
4. Have a second person independently reconcile eligible settled balances and the payment schedule without seeing either answer. Record disagreements, missing data, false reassurances and unnecessary escalations. Document what actually happened separately. A canceled payment is not proof of a prevented loss.
5. Compare paired errors, decision time and actionable changes by operator. Report the number of genuinely unsafe cases separately. Stop and investigate any false reassurance. Thirty cases test feasibility only. Expand across operators and time before claiming reliability. Zero unsafe cases leaves detection untested.

Local case columns

    case_id,operator_alias,cutoff_utc,baseline_call,baseline_seconds,guard_call,guard_utc,guard_seconds,independent_label,actual_outcome,action_changed,exclusion_reason

No automatic score increase. Require a prospective comparison, independent replication and documented operator benefit before claiming operational validation.

## Running the private pilot

Open /pilot on the Treasury Guard site. Use one session per consenting operator and export the log before closing the tab. Keep exported logs private. The app has no pilot submission endpoint. Use a separate confidential register for case aliases, deadlines, proof of balances, reviewer identity, actual settlement evidence and reasons for exclusions. Match sequential case IDs to that register. Do not upload real cases to this repository. The app records the initial assessment before showing its answer, but it cannot establish who supplied an independent label. The paired comparison concerns coverage at the decision time. Actual outcomes may differ after interventions. An unknown actual outcome never establishes prevention.

For the feasibility trial, include documented dated USD bills and a minimum cash floor. The guard calculates the earliest negative balance with no future credits, starting on the payment date. Include past-due amounts as due immediately. Reconcile unrelated spending separately. Verify the input period independently. If any amount is uncertain, log an unscored case. The check accepts up to 100 obligations within 365 days.

Run node scripts/pilot-drill.mjs to reproduce 30 synthetic cases. The comparator checks only whether the starting balance covers the immediate payment. It is deliberately simple and does not represent operator performance. No real participant records are included.
