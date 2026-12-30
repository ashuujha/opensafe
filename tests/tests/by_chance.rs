//! Everything at once. Five savers, two helpers and a thief do whatever the dice say, on six places. Two
//! places are honest. One is the thief's with tied hands, sometimes with a coin hidden before. One has a
//! boss with free hands, one lends against the thief's own coin, and one opens and closes.
//!
//! The only assumption: at least once in six days somebody honest looks at the papers of the places in
//! the window. After every step, nobody but the one who moved may have lost anything.
//!
//! `WALKS=30 STEPS=600 cargo test --release thousands -- --nocapture` walks for longer.
use attacks::thieves::*;
use attacks::*;
use std::vec::Vec as List;

#[derive(Default, Debug)]
struct Tally {
    steps: u64,
    visits: u64,
    alarms: u64,
    thief_refused: u64,
    thief_allowed: u64,
    cuts: u64,
    steps_with_money_away: u64,
    dollars_earned: i128,
}

#[test]
fn thousands_of_steps_by_chance() {
    let mut tally = Tally::default();
    let from = setting("FROM", 1);
    for seed in from..from + setting("WALKS", 2) {
        walk(seed, setting("STEPS", 400), &mut tally);
    }
    println!("{tally:?}");
}

struct Walk<'a> {
    w: World<'a>,
    strange: Address,
    mine: pool::Client<'a>,
    shaky: pool::Client<'a>,
    places: [Address; 6],
    savers: List<Address>,
    helpers: [Address; 3],
}

fn setup<'a>(hidden_coin: bool) -> Walk<'a> {
    let w = world();
    let strange = overpriced_coin(&w);
    w.mint(&w.cash.address, &w.thief, 2_000_000 * USD);
    let mine = w.busy_pool(&w.thief, Curve { base: 450_000, ..REAL }, 800_000);
    if hidden_coin {
        mine.mock_all_auths().queue_set_reserve(&strange, &rules_for(2));
    }
    w.tie(&mine, &w.thief);
    let free_hands = w.busy_pool(&w.thief, Curve { base: 500_000, ..REAL }, 800_000);
    let shaky = w.busy_pool(&w.team, Curve { base: 400_000, ..REAL }, 800_000);
    let (worthless, _) = pool_with_a_worthless_coin(&w);
    let places = [&w.first, &w.good, &shaky, &mine, &free_hands, &worthless]
        .map(|pool| pool.address.clone());
    let savers = (0..5).map(|_| w.rich(1_000_000)).collect();
    let helpers = [w.stranger(), w.stranger(), w.thief.clone()];
    Walk { w, strange, mine, shaky, places, savers, helpers }
}

fn walk(seed: u64, steps: u64, tally: &mut Tally) {
    let mut dice = Dice(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1);
    let hidden_coin = dice.roll(2) == 0;
    let Walk { w, strange, mine, shaky, places, savers, helpers } = &setup(hidden_coin);
    let (signed, cash, start) = (w.safe.mock_all_auths(), &w.cash, w.e.ledger().timestamp());
    let claims = || -> List<i128> { savers.iter().map(|who| w.safe.claim(who)).collect() };
    let (mut put_in, mut unseen) = ([0i128; 5], 0u64);

    for _ in 0..steps {
        if w.e.ledger().timestamp() > start + 150 * DAY {
            break;
        }
        tally.steps += 1;
        let before = claims();
        let mut moved = usize::MAX;
        let place = places[dice.roll(6) as usize].clone();
        let helper = helpers[dice.roll(3) as usize].clone();
        let who = dice.roll(5) as usize;
        let named = (dice.roll(2) == 0).then(|| strange.clone());
        let mut helper_did = |ok: bool| {
            if helper == w.thief {
                *(if ok { &mut tally.thief_allowed } else { &mut tally.thief_refused }) += 1;
            }
            ok as u64
        };
        match dice.roll(17) {
            0 | 1 => {
                let amount = (dice.roll(60_000) as i128 + 1) * USD + dice.roll(9_999_999) as i128;
                if signed.try_join(&savers[who], &amount, &savers[who]).is_ok() {
                    put_in[who] += amount;
                    moved = who;
                }
            }
            2 => {
                let shares = w.safe.shares(&savers[who]) * (dice.roll(1000) as i128 + 1) / 1000;
                let had = cash.balance(&savers[who]);
                if shares > 0 && signed.try_leave(&savers[who], &shares).is_ok() {
                    put_in[who] -= cash.balance(&savers[who]) - had;
                    moved = who;
                }
            }
            3 | 4 => drop(helper_did(w.safe.try_note(&place).is_ok())),
            5 | 6 => tally.visits += helper_did(w.safe.try_carry(&place, &helper).is_ok()),
            7 => tally.alarms += helper_did(w.safe.try_ring(&helper, &place, &named).is_ok()),
            8 => drop(w.safe.collect(&helper)),
            9 => {
                let kind = [BORROW, REPAY, WITHDRAW, SUPPLY][dice.roll(4) as usize];
                let amount = (dice.roll(200_000) as i128 + 1) * USD;
                let pool = pool::Client::new(&w.e, &place);
                request(&pool, &w.bank, &[(kind, &cash.address, amount)]);
            }
            10 => {
                let amount = (dice.roll(300_000) as i128 + 1) * USD;
                let _ = signed.try_join(&w.thief, &amount, &w.thief);
            }
            11 => {
                let shares = w.safe.shares(&w.thief) * (dice.roll(1000) as i128 + 1) / 1000;
                let _ = signed.try_leave(&w.thief, &shares);
            }
            12 => {
                let gift = dice.roll(1000) as i128 * USD;
                cash.mock_all_auths().transfer(&w.thief, &w.safe.address, &gift);
            }
            13 => {
                let insurance = w.blend.backstop.mock_all_auths();
                let part = 15_000 * USD;
                match dice.roll(3) {
                    0 => {
                        let status = dice.roll(3) as u32 * 2;
                        let _ = shaky.mock_all_auths().try_set_status(&status);
                    }
                    1 => drop(insurance.try_queue_withdrawal(&w.team, &shaky.address, &part)),
                    _ => drop(insurance.try_dequeue_withdrawal(&w.team, &shaky.address, &part)),
                }
            }
            14 => drop(signed.try_set_exit(&savers[who], &savers[who])),
            15 => {
                // Now and then most of the others leave the place where the safe is, or come back.
                if let (Some(place), true) = (w.safe.books().place, dice.roll(3) == 0) {
                    let pool = pool::Client::new(&w.e, &place);
                    let amount = (dice.roll(500_000) as i128 + 500_000) * USD;
                    request(&pool, &w.bank, &[(REPAY, &cash.address, 5_000_000 * USD)]);
                    let kind = if dice.roll(2) == 0 { WITHDRAW } else { SUPPLY };
                    request(&pool, &w.bank, &[(kind, &cash.address, amount)]);
                }
                tally.cuts += w.safe.try_trim().is_ok() as u64;
            }
            _ => {
                let days = dice.roll(6);
                unseen += days * DAY;
                if unseen >= 6 * DAY {
                    unseen = days * DAY;
                    // Whoever watches does not have to know which coin hides there.
                    if hidden_coin && w.safe.ask(&mine.address, &None) != 0 {
                        let _ = w.safe.try_ring(&helpers[0], &mine.address, &None);
                    }
                }
                places[..4].iter().for_each(|place| drop(w.safe.try_note(place)));
                w.pass(days * DAY + dice.roll(DAY));
                if mine.try_set_reserve(strange).is_ok() {
                    w.grab(mine, &w.thief, strange, 1_000 * USD); // the coin is in, and he robs the pool
                    w.others_run_first(mine);
                }
                let _ = shaky.try_update_status();
            }
        }

        for (other, (had, has)) in before.iter().zip(claims()).enumerate() {
            assert!(other == moved || has + 3 >= *had, "seed {seed}: saver {other} lost something");
        }
        w.assert_books(savers, helpers);
        if let Some(place) = w.safe.books().place {
            tally.steps_with_money_away += 1;
            assert!(!places[4..].contains(&place), "seed {seed}: in a thief's place");
            assert!(!hidden_coin || place != mine.address, "seed {seed}: next to a hidden coin");
        }
    }

    // The loans are paid back, and everybody leaves.
    for pool in [&w.first, &w.good, shaky, mine] {
        request(pool, &w.bank, &[(REPAY, &cash.address, 5_000_000 * USD)]);
    }
    for (number, who) in savers.iter().enumerate() {
        let (shares, had) = (w.safe.shares(who), cash.balance(who));
        if shares > 0 {
            signed.leave(who, &shares);
        }
        let short = put_in[number] - (cash.balance(who) - had);
        assert!(short <= 200, "seed {seed}: saver {number} is short of {short}");
        tally.dollars_earned -= short;
    }
    tally.dollars_earned = tally.dollars_earned.max(0);
}
