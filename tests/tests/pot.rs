//! Friends fill a pot together. Everything that one of them, or a stranger, can try to get more out of it than his part.
use attacks::*;
use ed25519_dalek::{Signer, SigningKey};
use pot::{No, Pots, PotsClient};
use soroban_sdk::testutils::{MockAuth, MockAuthInvoke};
use soroban_sdk::xdr::ToXdr;
use soroban_sdk::{IntoVal, Val};

#[cfg(feature = "wasm")]
mod pot_wasm {
    soroban_sdk::contractimport!(file = "../target/wasm32v1-none/release/pot.wasm");
}

struct Party<'a> {
    w: World<'a>,
    pots: PotsClient<'a>,
    /// The key in the link.
    key: SigningKey,
    id: u32,
    ashu: Address,
    riya: Address,
    sam: Address,
    hotel: Address,
}

fn text(w: &World, words: &str) -> String {
    String::from_str(&w.e, words)
}

fn pots_on<'a>(w: &World<'a>) -> PotsClient<'a> {
    let args = (w.safe.address.clone(), w.cash.address.clone());
    #[cfg(not(feature = "wasm"))]
    let id = w.e.register(Pots, args);
    #[cfg(feature = "wasm")]
    let id = w.e.register(pot_wasm::WASM, args);
    PotsClient::new(&w.e, &id)
}

/// Ashu made the pot, and put $300 in it. Riya has $200 in it, and Sam $100.
fn party<'a>() -> Party<'a> {
    let w = world();
    let pots = pots_on(&w);
    let key = SigningKey::from_bytes(&[7; 32]);
    let [ashu, riya, sam] = [1_000, 1_000, 1_000].map(|dollars| w.rich(dollars));
    let door = BytesN::from_array(&w.e, key.verifying_key().as_bytes());
    let name = text(&w, "Goa trip");
    let id = pots.mock_all_auths().make(&ashu, &text(&w, "Ashu"), &name, &door, &(300 * USD));
    let hotel = w.stranger();
    let p = Party { w, pots, key, id, ashu, riya, sam, hotel };
    p.enter(&p.riya, "Riya", 200);
    p.enter(&p.sam, "Sam", 100);
    p
}

impl<'a> Party<'a> {
    fn pass(&self, key: &SigningKey, pot: u32, who: &Address) -> BytesN<64> {
        let words = (self.pots.address.clone(), pot, who.clone()).to_xdr(&self.w.e);
        let bytes: std::vec::Vec<u8> = words.iter().collect();
        BytesN::from_array(&self.w.e, &key.sign(&bytes).to_bytes())
    }

    fn enter(&self, who: &Address, nick: &str, dollars: i128) {
        let pass = self.pass(&self.key, self.id, who);
        let nick = text(&self.w, nick);
        self.signed().enter(&self.id, who, &nick, &(dollars * USD), &pass);
    }

    /// Whoever is named in a call has signed it, and only that call. Nobody else has signed anything.
    fn signed(&self) -> PotsClient<'a> {
        self.pots.mock_all_auths()
    }

    fn shares(&self, who: &Address) -> i128 {
        self.pots.pot(&self.id).members.iter().find(|m| m.who == *who).map_or(0, |m| m.shares)
    }

    fn all_out(&self, who: &Address) -> i128 {
        self.signed().take(&self.id, who, &self.shares(who))
    }

    fn ask(&self, who: &Address, to: &Address, dollars: i128) -> bool {
        self.signed().ask(&self.id, who, to, &(dollars * USD), &text(&self.w, "Hotel"))
    }

    fn worth(&self) -> i128 {
        self.pots.worth(&self.id)
    }

    /// The shares that are written down are never more than the shares that are there.
    fn assert_backed(&self, pots: u32) {
        let written: i128 = (1..=pots)
            .flat_map(|id| self.pots.pot(&id).members.iter().collect::<std::vec::Vec<_>>())
            .map(|m| m.shares)
            .sum();
        let there = self.w.safe.shares(&self.pots.address);
        assert!(written <= there && there - written < 10_000, "{written} written, {there} there");
    }
}

fn why<T: core::fmt::Debug, X: core::fmt::Debug>(
    answer: Result<Result<T, X>, Result<soroban_sdk::Error, soroban_sdk::InvokeError>>,
) -> No {
    let Err(Ok(error)) = answer else { panic!("expected a no: {answer:?}") };
    No::try_from(error).unwrap_or_else(|_| panic!("not one of the pot's reasons: {error:?}"))
}

fn close(a: i128, b: i128) -> bool {
    (a - b).abs() < 20
}

#[test]
fn friends_fill_a_pot_and_each_gets_his_own_part_back_with_interest() {
    let p = party();
    assert!(close(p.worth(), 600 * USD));
    p.w.weeks(9);
    p.w.safe.carry(&p.w.good.address, &p.w.stranger());
    p.w.days(90);
    let worth = p.worth();
    assert!(worth > 601 * USD); // it earned while they waited
    let (ashu, riya, sam) = (p.all_out(&p.ashu), p.all_out(&p.riya), p.all_out(&p.sam));
    assert!(close(ashu, worth / 2) && close(riya, worth / 3) && close(sam, worth / 6));
    assert_eq!(p.w.cash.balance(&p.ashu), 700 * USD + ashu);
    assert_eq!(p.pots.pot(&p.id).members.len(), 0);
    p.assert_backed(1);
}

#[test]
fn nobody_can_run_away_with_it_and_that_includes_the_one_who_made_it() {
    let p = party();
    let everything = p.w.safe.shares(&p.pots.address);
    for who in [&p.ashu, &p.riya, &p.sam] {
        assert_eq!(why(p.signed().try_take(&p.id, who, &everything)), No::NotYours);
        assert_eq!(why(p.signed().try_take(&p.id, who, &(p.shares(who) + 1))), No::NotYours);
        assert_eq!(why(p.signed().try_take(&p.id, who, &-1)), No::NotYours);
        // He asks the pot to pay everything to himself. His own yes is not enough.
        assert!(!p.ask(who, who, 599));
        assert!(!p.signed().yes(&p.id, who, &p.pots.pot(&p.id).bills));
    }
    let thief = p.w.stranger();
    assert_eq!(why(p.signed().try_take(&p.id, &thief, &1)), No::NotInThisPot);
    let bill = p.signed().try_ask(&p.id, &thief, &thief, &USD, &text(&p.w, "Hotel"));
    assert_eq!(why(bill), No::NotInThisPot);
    let number = p.pots.pot(&p.id).bills;
    assert_eq!(why(p.signed().try_yes(&p.id, &thief, &number)), No::NotInThisPot);
    assert_eq!(why(p.signed().try_no(&p.id, &thief, &number)), No::NotInThisPot);
    assert_eq!(why(p.signed().try_put(&p.id, &thief, &USD)), No::NotInThisPot);
    assert!(close(p.worth(), 600 * USD));
}

/// The money lies in OpenSafe under the name of the pots. Nobody can pretend to be the pots there.
#[test]
fn the_way_around_the_pot_is_closed_too() {
    let p = party();
    let (pots, safe) = (&p.pots.address, &p.w.safe);
    let shares = safe.shares(pots);
    let as_ashu = |name: &str, args: soroban_sdk::Vec<Val>| {
        let invoke =
            MockAuthInvoke { contract: &safe.address, fn_name: name, args, sub_invokes: &[] };
        p.w.e.mock_auths(&[MockAuth { address: &p.ashu, invoke: &invoke }]);
    };
    as_ashu("leave", (pots, shares).into_val(&p.w.e));
    assert!(safe.try_leave(pots, &shares).is_err());
    as_ashu("set_exit", (pots, &p.ashu).into_val(&p.w.e));
    assert!(safe.try_set_exit(pots, &p.ashu).is_err());
    assert_eq!(safe.exit(pots), *pots);
    assert_eq!(safe.shares(pots), shares);
}

#[test]
fn nothing_happens_without_the_signature_of_the_one_who_is_named() {
    let p = party();
    let (e, id) = (&p.w.e, p.id);
    p.ask(&p.ashu, &p.hotel, 100);
    e.set_auths(&[]);
    let (pots, nick) = (&p.pots, text(&p.w, "Eve"));
    let (new, door) = (p.w.rich(10), BytesN::from_array(e, &[1; 32]));
    assert!(pots.try_make(&new, &nick, &nick, &door, &USD).is_err());
    assert!(pots.try_enter(&id, &new, &nick, &USD, &p.pass(&p.key, id, &new)).is_err());
    assert!(pots.try_put(&id, &p.riya, &USD).is_err());
    assert!(pots.try_lock(&id, &p.riya, &true).is_err());
    assert!(pots.try_take(&id, &p.riya, &1).is_err());
    assert!(pots.try_ask(&id, &p.riya, &new, &USD, &nick).is_err());
    assert!(pots.try_yes(&id, &p.riya, &1).is_err());
    assert!(pots.try_no(&id, &p.riya, &1).is_err());
    // Somebody else's signature does not help.
    let args = (id, &p.riya, 1i128).into_val(e);
    let invoke =
        MockAuthInvoke { contract: &pots.address, fn_name: "take", args, sub_invokes: &[] };
    e.mock_auths(&[MockAuth { address: &p.ashu, invoke: &invoke }]);
    assert!(pots.try_take(&id, &p.riya, &1).is_err());
}

/// What a person signs when he puts money in covers his own payment, and nothing else.
#[test]
fn one_signature_puts_the_money_in_and_can_do_nothing_else() {
    let p = party();
    let args: soroban_sdk::Vec<Val> = (p.id, &p.riya, 5 * USD).into_val(&p.w.e);
    let payment = MockAuthInvoke {
        contract: &p.w.cash.address,
        fn_name: "transfer",
        args: (&p.riya, &p.pots.address, 5 * USD).into_val(&p.w.e),
        sub_invokes: &[],
    };
    let invoke =
        MockAuthInvoke { contract: &p.pots.address, fn_name: "put", args, sub_invokes: &[payment] };
    p.w.e.mock_auths(&[MockAuth { address: &p.riya, invoke: &invoke }]);
    p.pots.put(&p.id, &p.riya, &(5 * USD));
    assert_eq!(p.w.cash.balance(&p.riya), 795 * USD);
    assert_eq!(p.w.cash.balance(&p.pots.address), 0);
}

#[test]
fn only_somebody_with_the_link_comes_in() {
    let p = party();
    let (eve, nick) = (p.w.rich(100), text(&p.w, "Eve"));
    let try_with = |pass: BytesN<64>| p.signed().try_enter(&p.id, &eve, &nick, &USD, &pass).is_ok();
    let wrong_key = SigningKey::from_bytes(&[8; 32]);
    assert!(!try_with(p.pass(&wrong_key, p.id, &eve)));
    assert!(!try_with(p.pass(&p.key, p.id, &p.riya))); // Riya's pass, copied from the ledger
    assert!(!try_with(p.pass(&p.key, p.id + 1, &eve))); // a pass for another pot
    assert!(!try_with(BytesN::from_array(&p.w.e, &[0; 64])));
    assert!(try_with(p.pass(&p.key, p.id, &eve)));
    let again = p.signed().try_enter(&p.id, &eve, &nick, &USD, &p.pass(&p.key, p.id, &eve));
    assert_eq!(why(again), No::AlreadyIn);
}

/// The link has gone round too far. The friends are all there, so one of them locks the pot.
#[test]
fn nobody_comes_into_a_locked_pot() {
    let p = party();
    let (eve, nick) = (p.w.rich(100), text(&p.w, "Eve"));
    let pass = p.pass(&p.key, p.id, &eve);
    assert_eq!(why(p.signed().try_lock(&p.id, &eve, &true)), No::NotInThisPot);
    p.ask(&p.ashu, &p.hotel, 300);
    p.signed().lock(&p.id, &p.riya, &true);
    assert_eq!(why(p.signed().try_enter(&p.id, &eve, &nick, &USD, &pass)), No::Locked);
    // Whoever is in it can do everything as before.
    p.signed().yes(&p.id, &p.riya, &1);
    assert!(p.signed().yes(&p.id, &p.sam, &1));
    p.signed().put(&p.id, &p.sam, &USD);
    p.all_out(&p.sam);
    let back = p.signed().try_enter(&p.id, &p.sam, &nick, &USD, &p.pass(&p.key, p.id, &p.sam));
    assert_eq!(why(back), No::Locked);
    assert_eq!(why(p.signed().try_lock(&p.id, &p.sam, &false)), No::NotInThisPot);
    p.signed().lock(&p.id, &p.ashu, &false);
    p.signed().enter(&p.id, &eve, &nick, &USD, &pass);
}

#[test]
fn a_bill_is_paid_when_everybody_has_said_yes_and_not_before() {
    let p = party();
    assert!(!p.ask(&p.ashu, &p.hotel, 300));
    assert!(!p.signed().yes(&p.id, &p.ashu, &1)); // he cannot say it twice
    assert!(!p.signed().yes(&p.id, &p.riya, &1));
    assert_eq!(p.w.cash.balance(&p.hotel), 0);
    assert!(p.signed().yes(&p.id, &p.sam, &1));
    assert_eq!(p.w.cash.balance(&p.hotel), 300 * USD);
    // Everybody gave half of what he had.
    let pot = p.pots.pot(&p.id);
    assert!(pot.bill.is_empty() && pot.members.iter().all(|member| !member.yes));
    assert_eq!(pot.paid.last().unwrap().what, text(&p.w, "Hotel"));
    let half =
        |who| p.w.safe.claim(&p.pots.address) * p.shares(who) / p.w.safe.shares(&p.pots.address);
    assert!(close(half(&p.ashu), 150 * USD) && close(half(&p.riya), 100 * USD));
    assert!(close(half(&p.sam), 50 * USD));
    // The same yes does not pay it again.
    assert_eq!(why(p.signed().try_yes(&p.id, &p.sam, &1)), No::NoSuchBill);
    p.assert_backed(1);
}

/// Ashu asks for the hotel. Riya says yes. Then he quickly puts himself in the place of the hotel.
#[test]
fn a_yes_counts_for_one_bill_only() {
    let p = party();
    p.ask(&p.ashu, &p.hotel, 300);
    p.signed().yes(&p.id, &p.riya, &1);
    p.ask(&p.ashu, &p.ashu, 300);
    assert_eq!(why(p.signed().try_yes(&p.id, &p.sam, &1)), No::NoSuchBill); // Sam meant the hotel
    assert!(!p.signed().yes(&p.id, &p.sam, &2));
    assert!(!p.pots.pot(&p.id).bill.is_empty()); // Riya has not said yes to this one
    p.signed().no(&p.id, &p.riya, &2);
    assert!(p.pots.pot(&p.id).bill.is_empty());
    assert_eq!(p.w.cash.balance(&p.hotel) + p.w.cash.balance(&p.ashu), 700 * USD);
}

/// If Sam could leave after Riya's yes, she would pay a part of his part. So the bill falls.
#[test]
fn if_the_group_or_its_money_changes_everybody_is_asked_again() {
    let p = party();
    let open = || !p.pots.pot(&p.id).bill.is_empty();
    p.ask(&p.ashu, &p.hotel, 300);
    p.signed().yes(&p.id, &p.riya, &1);
    p.all_out(&p.sam);
    assert!(!open());
    p.ask(&p.ashu, &p.hotel, 300);
    p.enter(&p.sam, "Sam", 100);
    assert!(!open());
    p.ask(&p.ashu, &p.hotel, 300);
    p.signed().put(&p.id, &p.riya, &USD);
    assert!(!open());
    assert!(p.pots.pot(&p.id).members.iter().all(|member| !member.yes));
}

#[test]
fn a_bill_that_is_too_big_changes_nothing() {
    let p = party();
    p.ask(&p.ashu, &p.hotel, 601);
    p.signed().yes(&p.id, &p.riya, &1);
    let before = p.pots.pot(&p.id);
    assert_eq!(why(p.signed().try_yes(&p.id, &p.sam, &1)), No::NotEnough);
    assert_eq!(p.pots.pot(&p.id), before);
    let huge = p.signed().try_ask(&p.id, &p.ashu, &p.hotel, &i128::MAX, &text(&p.w, "All"));
    assert!(huge.is_ok()); // he may ask for anything
    p.signed().yes(&p.id, &p.riya, &2);
    assert_eq!(why(p.signed().try_yes(&p.id, &p.sam, &2)), No::NotEnough);
    for amount in [0, -5] {
        let bill = p.signed().try_ask(&p.id, &p.ashu, &p.hotel, &amount, &text(&p.w, "Hotel"));
        assert_eq!(why(bill), No::TooSmall);
    }
}

/// A second pot is full of money. A bill of the first one cannot touch it.
#[test]
fn one_pot_never_pays_for_another() {
    let p = party();
    let rich = p.w.rich(50_000);
    let door = BytesN::from_array(&p.w.e, &[9; 32]);
    let name = text(&p.w, "Farewell");
    let other = p.signed().make(&rich, &text(&p.w, "Rich"), &name, &door, &(50_000 * USD));
    p.ask(&p.ashu, &p.hotel, 700);
    p.signed().yes(&p.id, &p.riya, &1);
    assert_eq!(why(p.signed().try_yes(&p.id, &p.sam, &1)), No::NotEnough);
    assert_eq!(why(p.signed().try_take(&other, &p.ashu, &1)), No::NotInThisPot);
    assert!(close(p.pots.worth(&other), 50_000 * USD));
    // Alone in a pot, one yes is everybody.
    assert!(p.signed().ask(&other, &rich, &p.hotel, &(20_000 * USD), &text(&p.w, "Hall")));
    assert_eq!(p.w.cash.balance(&p.hotel), 20_000 * USD);
    assert!(close(p.worth(), 600 * USD) && close(p.pots.worth(&other), 30_000 * USD));
    p.assert_backed(2);
}

#[test]
fn when_the_pool_closes_the_pot_is_whole_and_can_pay_at_once() {
    let p = party();
    p.w.weeks(9);
    p.w.safe.carry(&p.w.good.address, &p.w.stranger());
    p.w.days(30);
    let before = p.worth();
    assert!(p.w.safe.books().place.is_some());
    p.w.good.mock_all_auths().set_status(&4);
    p.w.safe.ring(&p.w.stranger(), &p.w.good.address, &None);
    assert!(p.w.safe.books().place.is_none());
    assert!(p.worth() >= before);
    p.ask(&p.ashu, &p.hotel, 600);
    p.signed().yes(&p.id, &p.riya, &1);
    assert!(p.signed().yes(&p.id, &p.sam, &1));
    assert_eq!(p.w.cash.balance(&p.hotel), 600 * USD);
}

/// The pool has lent out everything. Then a pot has to wait, like every saver, and nothing is half done.
#[test]
fn a_pool_without_cash_makes_a_pot_wait_and_loses_nothing() {
    let p = party();
    p.w.weeks(9);
    p.w.safe.carry(&p.w.good.address, &p.w.stranger());
    p.w.others_run_first(&p.w.good);
    p.ask(&p.ashu, &p.hotel, 599);
    p.signed().yes(&p.id, &p.riya, &1);
    let before = (p.pots.pot(&p.id), p.w.safe.shares(&p.pots.address));
    assert!(p.signed().try_yes(&p.id, &p.sam, &1).is_err());
    assert_eq!((p.pots.pot(&p.id), p.w.safe.shares(&p.pots.address)), before);
    assert!(request(&p.w.good, &p.w.bank, &[(SUPPLY, &p.w.cash.address, 20_000 * USD)]));
    assert!(p.signed().yes(&p.id, &p.sam, &1));
}

#[test]
fn names_and_places_have_limits() {
    let p = party();
    let door = BytesN::from_array(&p.w.e, &[9; 32]);
    let make = |nick: &str, name: &str| {
        p.signed().try_make(&p.w.rich(1), &text(&p.w, nick), &text(&p.w, name), &door, &USD)
    };
    assert_eq!(why(make("", "Goa")), No::BadName);
    assert_eq!(why(make("Ashu", "")), No::BadName);
    assert_eq!(why(make(&"a".repeat(31), "Goa")), No::BadName);
    assert_eq!(why(make("Ashu", &"a".repeat(61))), No::BadName);
    assert!(make("आशु", "गोवा").is_ok());
    assert_eq!(why(p.pots.try_worth(&99)), No::NoSuchPot);

    let enter = |nick: &str, amount: i128| {
        let who = p.w.rich(1);
        let pass = p.pass(&p.key, p.id, &who);
        p.signed().try_enter(&p.id, &who, &text(&p.w, nick), &amount, &pass)
    };
    assert_eq!(why(enter("Ashu", USD)), No::NameIsTaken);
    assert_eq!(why(enter("Eve", 0)), No::TooSmall);
    assert_eq!(why(enter("Eve", -USD)), No::TooSmall);
    for n in 4..=12 {
        assert!(enter(&std::format!("Friend {n}"), USD).is_ok());
    }
    assert_eq!(why(enter("Friend 13", USD)), No::PotIsFull);
    // Twelve people say yes. That is the most work that one call can have.
    let pot = p.pots.pot(&p.id);
    p.ask(&p.ashu, &p.hotel, 500);
    for member in pot.members.iter().skip(1) {
        p.signed().yes(&p.id, &member.who, &1);
    }
    cost(&p.w.e, "the last of twelve says yes");
    assert_eq!(p.w.cash.balance(&p.hotel), 500 * USD);
    p.assert_backed(2);
}

/// A pot that lives for years does not grow for ever: it remembers the last five bills.
#[test]
fn only_the_last_bills_are_remembered() {
    let p = party();
    p.all_out(&p.riya);
    p.all_out(&p.sam);
    for dollars in 1..=7 {
        assert!(p.ask(&p.ashu, &p.hotel, dollars)); // alone, one yes is enough
    }
    let paid = p.pots.pot(&p.id).paid;
    let amounts: std::vec::Vec<i128> = paid.iter().map(|bill| bill.amount / USD).collect();
    assert_eq!(amounts, [3, 4, 5, 6, 7]);
    assert_eq!(p.w.cash.balance(&p.hotel), 28 * USD);
}

/// Three pots, everybody does whatever the dice say, and the pool earns, closes and opens. After every step, what
/// the others did has not cost anybody more than dust.
#[test]
fn hundreds_of_steps_by_chance() {
    for seed in 1..=setting("SEEDS", 12) {
        let p = party();
        let (w, mut dice) = (&p.w, Dice(seed * 7919));
        let people: std::vec::Vec<Address> = (0..5).map(|_| w.rich(100_000)).collect();
        let door = BytesN::from_array(&w.e, p.key.verifying_key().as_bytes());
        for _ in 0..2 {
            p.signed().make(&people[0], &text(w, "0"), &text(w, "Pot"), &door, &(100 * USD));
        }
        w.weeks(9);
        let part = |id: u32, who: &Address| {
            let shares =
                p.pots.pot(&id).members.iter().find(|m| m.who == *who).map_or(0, |m| m.shares);
            shares * w.safe.claim(&p.pots.address) / w.safe.shares(&p.pots.address).max(1)
        };
        for _ in 0..setting("STEPS", 60) {
            let id = 2 + dice.roll(2) as u32;
            let me = dice.roll(5) as usize;
            let (who, amount) = (&people[me], 1 + dice.roll(500_0000000) as i128);
            let before: std::vec::Vec<_> =
                people.iter().map(|who| [2, 3].map(|id| part(id, who))).collect();
            let pot = p.pots.pot(&id);
            let mut paid = None;
            match dice.roll(8) {
                0 | 1 => {
                    let (nick, pass) = (std::format!("{me}"), p.pass(&p.key, id, who));
                    if p.signed().try_enter(&id, who, &text(w, &nick), &amount, &pass).is_err() {
                        let _ = p.signed().try_put(&id, who, &amount);
                    }
                }
                2 => drop(p.signed().try_take(&id, who, &amount)),
                3 => drop(p.signed().try_ask(&id, who, &p.hotel, &amount, &text(w, "Bill"))),
                4 | 5 => {
                    let had = w.cash.balance(&p.hotel);
                    for who in &people {
                        let _ = p.signed().try_yes(&id, who, &pot.bills);
                    }
                    if w.cash.balance(&p.hotel) > had {
                        assert_eq!(
                            w.cash.balance(&p.hotel) - had,
                            pot.bill.first().unwrap().amount
                        );
                        paid = Some(id);
                    }
                }
                6 => {
                    let _ = w.safe.try_carry(&w.good.address, &w.stranger());
                    let _ = w.safe.try_ring(&w.stranger(), &w.good.address, &None);
                }
                _ => w.weeks(1),
            }
            p.assert_backed(3);
            for (i, before) in before.iter().enumerate() {
                for (at, id) in [2, 3].into_iter().enumerate() {
                    if i != me && paid != Some(id) {
                        assert!(
                            part(id, &people[i]) + 50 >= before[at],
                            "seed {seed}: {i} lost in pot {id}"
                        );
                    }
                }
            }
        }
        // Everybody can take everything out in the end.
        for id in 1..=3 {
            for member in p.pots.pot(&id).members.iter() {
                p.signed().take(&id, &member.who, &member.shares);
            }
            assert_eq!(p.pots.pot(&id).members.len(), 0);
        }
    }
}
