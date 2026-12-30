# How it was attacked

All of this runs on Stellar's own contract engine with Blend's real published code, on play money. `cargo test` runs
every line of it. The CI also runs it with the safe as real chain code.

## The simple idea, and how it is robbed

The first safe that everybody writes, us included, is "anyone may move the savings, and we count them after every
move". The count is right every time, and it does not help:

| Attack | What a $10,000 safe loses | Test |
| --- | --- | --- |
| A pool from Blend's own factory, with the thief's coin and the thief's prices | At least $9,980 by the next day, and the count still says $10,000 | `the_count_is_happy_and_the_next_day_the_money_is_gone` |
| A pool with the same code, prices, coins and rules as an honest one, whose code changes later (CAP-85) | All of it | `the_lender_changes_its_code_after_we_have_looked` |
| Borrowing everything at almost no interest, and never paying back | Nothing on paper, but after 90 days nothing can leave | `the_hostage` |
| A fixed list of good pools | Nothing, but it can never name a pool that opens later | `a_fixed_list_cannot_name_a_place_that_opens_later` |

They are in [holes_in_the_simple_idea.rs](../tests/tests/holes_in_the_simple_idea.rs), against
[the simple safe](../tests/naive-safe/src/lib.rs). OpenSafe refuses the first three and takes in the fourth.

Our own second idea fell too: "a pool boss who changes the rules has to wait a week, so the bell will bring the money
home in time". It does not, if the thief first borrows all the cash against good collateral
(`a_weeks_warning_is_worth_nothing_when_the_door_is_blocked`). That is why the safe now wants bosses with tied hands.

## What else is tried

| File | What it tries |
| --- | --- |
| [six_questions.rs](../tests/tests/six_questions.rs) | One wrong answer at a time, 200 pools put together by chance with the right answer worked out a second time, and Blend's eleven real pools as they stood on 27 December 2026. Only Fixed v2.1 passes |
| [moving.rs](../tests/tests/moving.rs) | A rate pumped up for a minute, old readings, a pool that we would be too big for, our own weight on the rate, an empty pool, and a pool that answers everything well and then keeps one dollar in a hundred |
| [bell.rs](../tests/tests/bell.rs) | Strange coins at the door, insurers who leave, pools that close, pools that pay nothing, pools with no cash |
| [pay_and_keys.rs](../tests/tests/pay_and_keys.rs) | Helpers who want pay without gain, a stolen key, blowing up the price of a share, a loss in a pool |
| [hostile_tests.rs](../tests/tests/hostile_tests.rs) | A stress test by a second AI assistant that had not written the safe: big visits in and out, pay while the savers lose, a helper who rings his own bell. Two of its attacks still work, and their names begin with `open_` |
| [by_chance.rs](../tests/tests/by_chance.rs) | Savers, helpers and a thief who do whatever the dice say on six pools. After every step, nobody but the one who moved may have lost anything |
| [pot.rs](../tests/tests/pot.rs) | Friends in a pot who want more than their part, a stranger without the link, a bill that changes after somebody has said yes, a friend who leaves before the bill is paid, a pot that would pay for another one, and hundreds of steps by chance |
| [testnet_story.rs](../tests/tests/testnet_story.rs) | A rehearsal of the testnet story, with one-minute weeks |

## Would the tests notice?

A test that always passes proves nothing. So [scripts/guards.mjs](../scripts/guards.mjs) switches off the guards of the
safe one at a time, 47 of them, and runs all the tests each time. Every time at least one test fails. The first round
found four guards that no test noticed, and four new tests came out of that. The pots have 29 guards more. There the first round found one that no test noticed: a pot
remembers only its last five bills. It has a test now. `npm run guards` does it all again, in about an hour, and [GitHub keeps the logs](https://github.com/ashuujha/opensafe/actions/workflows/guards.yml) of its
own runs.

## What the tests do not show

The world of the tests is ours. It has honest price lists apart from the thief's own, dollars that nobody freezes, and
at least one honest person who looks at a new pool's papers within six days. [The README](../README.md) lists what the
safe cannot stop. No outside auditor has looked at it.
