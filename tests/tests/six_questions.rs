//! The six questions: one wrong answer at a time, then pools put together by chance, then Blend's real ones.
use attacks::thieves::*;
use attacks::*;
use soroban_sdk::vec;
use soroban_sdk::Executable;

const CUT: u32 = 2_000_000;

#[test]
fn an_honest_place_passes() {
    let w = world();
    assert_eq!(w.safe.ask(&w.first.address, &None), 0);
    assert_eq!(w.safe.ask(&w.good.address, &None), 0);
    cost(&w.e, "the six questions");
}

#[test]
fn other_prices_and_strange_coins() {
    let w = world();
    let (team, feed, coins) = (&w.team, &w.prices.address, w.coins());
    let other_feed = price_list(&w.e, &w.team).address;
    let pool = w.pool(team, &other_feed, &coins, REAL, CUT, false);
    assert_eq!(w.safe.ask(&pool.address, &None), Refusal::OtherPriceList as u32);

    // Even a coin that nobody can borrow against is one too many.
    let strange = (w.new_coin(&w.thief), 0, 1);
    let more = [coins[0].clone(), coins[1].clone(), strange];
    let pool = w.pool(team, feed, &more, REAL, CUT, false);
    assert_eq!(w.safe.ask(&pool.address, &None), Refusal::StrangeCoin as u32);

    let (pool, _) = pool_with_a_worthless_coin(&w);
    assert_eq!(w.safe.ask(&pool.address, &None), Refusal::OtherPriceList as u32);
}

#[test]
fn looser_rules() {
    let w = world();
    let (coins, xlm) = (w.coins(), w.xlm.address.clone());
    let ask = |coins: &[CoinRule], curve, cut| {
        let pool = w.pool(&w.team, &w.prices.address, coins, curve, cut, false);
        w.safe.ask(&pool.address, &None)
    };
    let looser = Refusal::LooserRules as u32;
    assert_eq!(ask(&[(xlm.clone(), 7_600_000, 7_500_000), coins[1].clone()], REAL, CUT), looser);
    assert_eq!(ask(&[(xlm, 7_500_000, 7_600_000), coins[1].clone()], REAL, CUT), looser);
    assert_eq!(ask(&coins, Curve { full: 9_600_000, ..REAL }, CUT), looser);
    assert_eq!(ask(&coins, Curve { three: 9_999_999, ..REAL }, CUT), looser);
    assert_eq!(ask(&coins, REAL, 3_000_001), looser);
    // Nothing wrong with the rules, but nobody has insured it and it is not open.
    assert_eq!(ask(&coins, REAL, CUT), Refusal::ClosedOrUninsured as u32);
}

#[test]
fn rules_that_can_change() {
    let w = world();
    let (feed, coins) = (&w.prices.address, w.coins());
    let can_change = Refusal::RulesCanChange as u32;

    // A boss with free hands.
    let pool = w.pool(&w.thief, feed, &coins, REAL, CUT, true);
    assert_eq!(w.safe.ask(&pool.address, &None), can_change);
    // His hands get tied by a maker that the safe knows, for good. Now even a stranger's pool passes.
    w.tie(&pool, &w.thief);
    assert_eq!(w.safe.ask(&pool.address, &None), 0);

    // A boss that only wears the same code.
    let wardrobe = WardrobeClient::new(&w.e, &w.e.register(Wardrobe, ()));
    let real_code = w.e.deployer().upload_contract_wasm(tied_boss::WASM);
    wardrobe.wear(&real_code);
    let pool = w.pool(&w.thief, feed, &coins, REAL, CUT, true);
    let boss = wardrobe.make_boss(&w.thief, &pool.address);
    pool.mock_all_auths().propose_admin(&boss);
    tied_boss::Client::new(&w.e, &boss).take();
    assert_eq!(boss.executable(), Some(Executable::Wasm(real_code)));
    assert_eq!(w.safe.ask(&pool.address, &None), can_change);
}

#[test]
fn a_change_that_is_waiting() {
    let w = world();
    let pool = w.pool(&w.team, &w.prices.address, &w.coins(), REAL, CUT, true);
    let (boss, xlm) = (pool.mock_all_auths(), &w.xlm.address);
    assert_eq!(w.safe.ask(&pool.address, &None), 0);

    // A new rule for a coin that we know is found without any hint.
    boss.queue_set_reserve(xlm, &reserve(0, 9_000_000, 9_000_000, REAL));
    assert_eq!(w.safe.ask(&pool.address, &None), Refusal::RulesCanChange as u32);
    boss.cancel_set_reserve(xlm);
    assert_eq!(w.safe.ask(&pool.address, &None), 0);

    // A strange coin at the door is hidden until somebody names it. A wrong name changes nothing.
    let strange = w.new_coin(&w.thief);
    boss.queue_set_reserve(&strange, &rules_for(2));
    assert_eq!(w.safe.ask(&pool.address, &None), 0);
    assert_eq!(w.safe.ask(&pool.address, &Some(w.stranger())), 0);
    assert_eq!(w.safe.ask(&pool.address, &Some(strange)), Refusal::RulesCanChange as u32);
}

/// Pools put together by chance, most of them with something wrong. What the safe should say is worked
/// out here a second time, from the recipe alone. `POOLS=1000 cargo test two_hundred` makes more of them.
#[test]
fn two_hundred_pools_by_chance() {
    let (w, mut dice) = (world(), Dice(0x5EED_CAFE_1234_5678));
    let pools = setting("POOLS", 200);
    insure_many(&w, pools as i128);
    let other_feed = price_list(&w.e, &w.team).address;
    let strange = w.new_coin(&w.thief);
    let mut said = [0u32; 7];
    for number in 0..pools {
        let wrong_feed = dice.roll(9) == 0;
        let strange_coin = dice.roll(9) == 0;
        let open = dice.roll(5) > 0;
        let boss = dice.roll(4); // 0: known, 1: free hands, 2 and 3: hands get tied
        let mut looser = false;
        let mut coins = w.coins().to_vec();
        if dice.roll(4) == 0 {
            coins.remove(0);
        }
        for coin in coins.iter_mut() {
            match dice.roll(12) {
                0 => (coin.1, looser) = (coin.1 + 1 + dice.roll(400_000) as u32, true),
                1 => (coin.2, looser) = (coin.2 + 1 + dice.roll(400_000) as u32, true),
                2 => coin.1 -= dice.roll(1_000_000) as u32, // stricter is fine
                _ => {}
            }
        }
        let (mut curve, mut cut) = (REAL, CUT);
        match dice.roll(16) {
            0 => (curve.three, looser) = (9_999_999 - dice.roll(5_000_000) as u32, true),
            1 => (curve.full, looser) = (9_500_001 + dice.roll(499_999) as u32, true),
            2 => (cut, looser) = (3_000_001 + dice.roll(6_000_000) as u32, true),
            3 => (curve.three, curve.full, cut) = (10_000_000, 9_500_000, 3_000_000), // just inside
            _ => {}
        }
        if strange_coin {
            coins.push((strange.clone(), 1, 1));
        }
        let feed = if wrong_feed { &other_feed } else { &w.prices.address };
        let first_boss = if boss == 0 { &w.team } else { &w.thief };
        let pool = w.pool(first_boss, feed, &coins, curve, cut, open);
        let waiting = dice.roll(8);
        if waiting < 2 {
            let known = waiting == 0;
            let coin = if known { coins[0].0.clone() } else { w.stranger() };
            let index = if known { 0 } else { coins.len() as u32 };
            pool.mock_all_auths().queue_set_reserve(&coin, &reserve(index, 1, 1, REAL));
        }
        if boss >= 2 {
            w.tie(&pool, &w.thief);
        }

        let should = match () {
            _ if wrong_feed => 2,
            _ if strange_coin => 3,
            _ if looser => 4,
            _ if boss == 1 || waiting == 0 => 5,
            _ if !open => 6,
            _ => 0,
        };
        let mut is = w.safe.ask(&pool.address, &None);
        if strange_coin && looser && is == 4 {
            is = 3; // both are wrong, and the safe may name either first
        }
        assert_eq!(is, should, "pool {number}");
        said[is as usize] += 1;
    }
    println!("{pools} pools: {} let in, refused by question {:?}", said[0], &said[1..]);
    assert!(said.iter().enumerate().all(|(question, times)| question == 1 || *times > 0));
}

fn insure_many(w: &World, pools: i128) {
    let shares = &w.blend.backstop_token;
    let blnd = shares.get_tokens().iter().find(|coin| *coin != w.cash.address).unwrap();
    let times = pools / 8 + 1;
    w.mint(&blnd, &w.team, times * 2_001_000 * USD);
    w.mint(&w.cash.address, &w.team, times * 50_100 * USD);
    let most = vec![&w.e, times * 2_001_000 * USD, times * 50_100 * USD];
    shares.mock_all_auths().join_pool(&(times * 199_900 * USD), &most, &w.team);
}

struct RealPool {
    name: &'static str,
    old_maker: bool,
    same_feed: bool,
    tied: bool,
    status: u32,
    sealed: bool,
    coins: &'static [(&'static str, u32, u32)],
}
const REAL_POOLS: &[RealPool] = include!("real_pools.in");

/// Blend's eleven pools as they stood on the main network on 27 December 2026, rebuilt here with Blend's
/// own code. A safe that began in Fixed V2 looks at each of them. Taken from the network: maker, price
/// list, boss, status, insurance, coins and how much each may carry. The interest rules are not, so all
/// of them get those of Fixed v2.1.
#[test]
fn the_eleven_real_pools() {
    let w = world();
    let e = &w.e;
    w.mint(&w.cash.address, &w.team, 100 * USD);
    let other_feed = price_list(e, &w.team).address;
    let new_maker = BlendFixture::deploy(e, &w.team, &w.new_coin(&w.team), &w.cash.address);
    e.cost_estimate().budget().reset_unlimited();
    e.set_auths(&[]);
    let free_hands = w.stranger();
    let mut known: std::vec::Vec<(&str, Address)> = std::vec::Vec::new();
    let mut pools = std::vec::Vec::new();
    for real in REAL_POOLS {
        let mut coins = std::vec::Vec::new();
        for (name, c_factor, l_factor) in real.coins {
            let seen = known.iter().find(|coin| coin.0 == *name).map(|coin| coin.1.clone());
            let coin = seen.unwrap_or_else(|| {
                let coin = w.new_coin(&w.team);
                known.push((name, coin.clone()));
                coin
            });
            coins.push((coin, *c_factor, *l_factor));
        }
        let maker = if real.old_maker { &w.blend } else { &new_maker };
        let boss = if real.tied { &w.team } else { &free_hands };
        let feed = if real.same_feed { &w.prices.address } else { &other_feed };
        let open = real.status <= 1 && real.sealed;
        let pool = make_pool(e, maker, boss, &w.team, feed, &coins, REAL, CUT, open);
        match real.status {
            0 | 1 => assert!(real.sealed),
            2 | 3 => pool.mock_all_auths().set_status(&real.status),
            4 | 5 => pool.mock_all_auths().set_status(&4),
            _ => {} // never opened
        }
        pools.push((real.name, pool));
    }
    let first = &pools.iter().find(|pool| pool.0 == "FixedV2").unwrap().1;
    let cash = &known[1].1; // the first pool lists XLM and then dollars
    let safe = |makers| {
        let trusted = Trusted { makers, bosses: vec![e, w.team.clone()], boss_makers: vec![e] };
        make_safe(e, &w.team, &first.address, cash, trusted, limits())
    };
    let old = w.blend.pool_factory.address.clone();
    let new = new_maker.pool_factory.address.clone();
    let (knows_one, knows_both) = (safe(vec![e, old.clone()]), safe(vec![e, old, new]));
    let mut passed = std::vec::Vec::new();
    for (name, pool) in &pools {
        assert_ne!(knows_one.ask(&pool.address, &None), 0);
        let answer = knows_both.ask(&pool.address, &None);
        println!("{name:<22} {answer}");
        if answer == 0 {
            passed.push(*name);
        }
    }
    assert_eq!(passed, ["FixedV2.1"]);
}
