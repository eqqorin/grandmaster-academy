# Difference in the tactical test contract

The [first run](https://github.com/eqqorin/grandmaster-academy/actions/runs/53041093657) passed both new tests and failed the existing tactical test for a second occurrence. It expected a1b1 with zero score. The modified search chose a1b2. The test explicitly encodes the earlier twofold shortcut. The run stopped there, before the historical and puzzle comparison.

Keep the [original plan](PLAN.md) and search patch unchanged. The new build script tests the unmodified control against the complete original suite. Only in the trial's scratch directory, apply [expectations.patch](expectations.patch) to the one test that encodes the changed policy. Keep its winning and losing cases. Each now checks both the second and third appearance using synthetic key histories. The separate Qg7# example also tests legal move sequences and verifies the mate line. Both policies remain experimental comparisons. No default test or production file is modified.
