#![no_std]
//! Makes bosses with tied hands and remembers them, so that a contract can ask: "is this one of yours?"
//! It always uses the same code, straight from its fingerprint and never by reference (CAP-85), so what
//! it makes can never change into something else.
use soroban_sdk::{contract, contractimpl, contracttype, Address, BytesN, ContractExecutable, Env};

#[contracttype]
enum Key {
    Code,
    Made(Address),
}

#[contract]
pub struct BossMaker;

#[contractimpl]
impl BossMaker {
    pub fn __constructor(e: Env, code: BytesN<32>) {
        e.storage().instance().set(&Key::Code, &code);
    }

    /// Anyone may have a boss made for a pool. `owner` can open and close that pool later.
    pub fn make(e: Env, owner: Address, pool: Address, salt: BytesN<32>) -> Address {
        let code: BytesN<32> = e.storage().instance().get(&Key::Code).unwrap();
        let deployer = e.deployer().with_current_contract(salt);
        let boss = deployer.deploy_contract(ContractExecutable::Wasm(code), (owner, pool));
        e.storage()
            .persistent()
            .set(&Key::Made(boss.clone()), &true);
        boss
    }

    pub fn is_boss(e: Env, who: Address) -> bool {
        e.storage().persistent().has(&Key::Made(who))
    }
}
