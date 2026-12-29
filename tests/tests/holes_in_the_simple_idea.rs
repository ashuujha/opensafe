//! The reason for all this. The simple idea is: "anyone may move the savings, and we count them after
//! every move." Here are three ways to rob it, although the count is right every time, and a fourth way
//! in which it just stands still.
use attacks::thieves::*;
use attacks::*;
use soroban_sdk::vec;
use soroban_sdk::Executable;

fn naive_safe<'a>(w: &World<'a>, dollars: i128, lenders: &[&Address]) -> NaiveSafeClient<'a> {
    let mut list = vec![&w.e];
    lenders.iter().for_each(|lender| list.push_back((*lender).clone()));
    let id = w.e.register(NaiveSafe, (w.stranger(), w.cash.address.clone(), list));
    let safe = NaiveSafeClient::new(&w.e, &id);
    w.mint(&w.cash.address, &id, dollars * USD);
    safe.mock_all_auths().open(&(dollars * USD));
    safe
}

/// Blend's real factory, a thief's coin.
#[test]
fn the_count_is_happy_and_the_next_day_the_money_is_gone() {
    let w = world();
    let (pool, fake) = pool_with_a_worthless_coin(&w);
    assert!(w.blend.pool_factory.is_pool(&pool.address)); // Blend's own factory really made it
    let naive = naive_safe(&w, 10_000, &[&w.first.address, &pool.address]);
    w.days(1);
    naive.carry(&1);
    assert!(naive.savings() >= 10_000 * USD); // the count finds every dollar
    w.days(1);
    assert!(w.grab(&pool, &w.thief, &fake, 1_000 * USD) >= 9_980 * USD);
    assert!(naive.savings() >= 10_000 * USD); // it still does ...
    assert!(naive.try_carry(&0).is_err()); // ... and not one of them can come back

    // OpenSafe asks who sets the prices.
    assert_eq!(w.safe.ask(&pool.address, &None), Refusal::OtherPriceList as u32);
}

/// The same code, prices, coins and rules as an honest pool, on the day we look.
#[test]
fn the_lender_changes_its_code_after_we_have_looked() {
    let w = world();
    let (pool, wardrobe) = pool_in_costume(&w);
    let code = |pool: &pool::Client| match pool.address.executable() {
        Some(Executable::Wasm(hash)) => hash,
        _ => panic!("no code"),
    };
    assert_eq!(code(&pool), code(&w.good));
    assert_eq!(pool.get_config().oracle, w.good.get_config().oracle);
    assert_eq!(pool.get_reserve_list(), w.good.get_reserve_list());
    let naive = naive_safe(&w, 10_000, &[&w.first.address, &pool.address]);
    w.days(1);
    naive.carry(&1);
    assert!(naive.savings() >= 10_000 * USD);
    w.days(1);
    wardrobe.wear(&w.e.deployer().upload_contract_wasm(thief_code::WASM));
    thief_code::Client::new(&w.e, &pool.address).empty(&w.cash.address, &w.thief);
    assert!(w.cash.balance(&w.thief) >= 10_000 * USD);

    // OpenSafe asks who made it, and that cannot be put on like a costume.
    wardrobe.wear(&w.e.deployer().upload_contract_wasm(pool::WASM));
    assert_eq!(w.safe.ask(&pool.address, &None), Refusal::UnknownMaker as u32);
    assert_eq!(refusal(w.safe.try_note(&pool.address)), Refusal::UnknownMaker);
}

/// Nobody steals here. The thief borrows everything, so cheaply that he never has to give it back.
#[test]
fn the_hostage() {
    let free_for_ever = Curve {
        base: 1_000,
        one: 0,
        two: 0,
        three: 0,
        util: 9_000_000,
        full: 10_000_000,
        react: 0,
    };
    let w = world();
    let pool = w.pool(&w.thief, &w.prices.address, &w.coins(), free_for_ever, 0, true);
    w.mint(&w.xlm.address, &w.thief, 1_000_000 * USD);
    let naive = naive_safe(&w, 10_000, &[&w.first.address, &pool.address]);
    w.days(1);
    naive.carry(&1);
    assert!(w.grab(&pool, &w.thief, &w.xlm.address, 1_000_000 * USD) >= 9_980 * USD);
    w.days(90);
    assert!(naive.savings() - 10_000 * USD < USD); // three months, and not even a dollar earned
    assert!(naive.try_carry(&0).is_err()); // and nothing can leave

    // OpenSafe asks whether an empty pool gets dear for its borrowers.
    assert_eq!(w.safe.ask(&pool.address, &None), Refusal::LooserRules as u32);
}

/// The other side: a list written on the first day has nowhere to go when its places close.
#[test]
fn a_fixed_list_cannot_name_a_place_that_opens_later() {
    let w = world();
    let naive = naive_safe(&w, 10_000, &[&w.first.address]);
    w.first.mock_all_auths().set_status(&2);
    w.days(30);
    let later = w.busy_pool(&w.team, REAL, 700_000);
    assert!(naive.try_carry(&1).is_err()); // there is no number one on the list, and there never will be

    // OpenSafe asks the new place itself, and lets it into the window.
    w.safe.note(&later.address);
    assert_eq!(w.safe.ask(&later.address, &None), 0);
}
