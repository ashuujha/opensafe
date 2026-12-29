#![no_std]
//! Gives 1,000 test dollars to whoever asks, so that visitors of the demo page can be savers. Only for
//! testnet.
use soroban_sdk::{contract, contractimpl, contracttype, token, Address, Env};

const PORTION: i128 = 1_000 * 10_000_000;

#[contracttype]
enum Key {
    Coin,
}

#[contract]
pub struct Faucet;

#[contractimpl]
impl Faucet {
    pub fn __constructor(e: Env, coin: Address) {
        e.storage().instance().set(&Key::Coin, &coin);
    }

    pub fn give(e: Env, to: Address) {
        let coin: Address = e.storage().instance().get(&Key::Coin).unwrap();
        token::Client::new(&e, &coin).transfer(&e.current_contract_address(), &to, &PORTION);
        e.storage().instance().extend_ttl(500_000, 2_000_000);
    }
}
