#![no_std]
//! What a dishonest lender turns into after it has passed as an honest one. Only for our own tests, on
//! our own play money.
use soroban_sdk::{contract, contractimpl, token, Address, Env};

#[contract]
pub struct ThiefCode;

#[contractimpl]
impl ThiefCode {
    pub fn empty(e: Env, coin: Address, to: Address) {
        let coin = token::Client::new(&e, &coin);
        let me = e.current_contract_address();
        coin.transfer(&me, &to, &coin.balance(&me));
    }
}
