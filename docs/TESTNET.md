# What happened on testnet

Written by `scripts/testnet.mjs` on 2026-12-29 18:27 UTC. A week lasts one minute here, and a
place may hold a quarter more after each one. Everything is play money, and every row can be looked up.

| Contract | Address |
| --- | --- |
| **OpenSafe** | [CAZFLRUC4QP4X55Z5Y6JYTCIEBYTIBRKLRWIDCHULFAYRO2V3IT6BPPM](https://stellar.expert/explorer/testnet/contract/CAZFLRUC4QP4X55Z5Y6JYTCIEBYTIBRKLRWIDCHULFAYRO2V3IT6BPPM) |
| Maker of tied bosses | [CAMMNJJVIZALGTTFM5Z6UMTUXIYYOU42WTFCT254IRRQX7FZVXLYKINR](https://stellar.expert/explorer/testnet/contract/CAMMNJJVIZALGTTFM5Z6UMTUXIYYOU42WTFCT254IRRQX7FZVXLYKINR) |
| Blend pool factory (our copy) | [CALNOTF2EGZF54BZELLT45BXNXX7XDARYZSQIM2PNYBMKJBKRBUA7GQT](https://stellar.expert/explorer/testnet/contract/CALNOTF2EGZF54BZELLT45BXNXX7XDARYZSQIM2PNYBMKJBKRBUA7GQT) |
| Blend insurance (our copy) | [CBQBAY22CNAQDCAC635UEGWQCHV6X6L7MLOMYXVXNHCWQEQAD3FDS2A5](https://stellar.expert/explorer/testnet/contract/CBQBAY22CNAQDCAC635UEGWQCHV6X6L7MLOMYXVXNHCWQEQAD3FDS2A5) |
| Pool Steady, the yardstick | [CCJBVEEAACNZ5GOS24GCT3GXWVVRE5RQQQESMSDS22QHN663A6PGLXC4](https://stellar.expert/explorer/testnet/contract/CCJBVEEAACNZ5GOS24GCT3GXWVVRE5RQQQESMSDS22QHN663A6PGLXC4) |
| Pool Better, which pays more | [CCBWUHNN6JAS7UJOXSRCPSAH2IVU47W4AAOQSBPZ3V7YLOICBLGLJA7J](https://stellar.expert/explorer/testnet/contract/CCBWUHNN6JAS7UJOXSRCPSAH2IVU47W4AAOQSBPZ3V7YLOICBLGLJA7J) |
| Pool Free Money, the thief's own coin | [CBK4TQMCJHYBCSYQ5BUINZ5AVAAXZ4JU6XWVXRAJE5AEZCJVP55MNQT2](https://stellar.expert/explorer/testnet/contract/CBK4TQMCJHYBCSYQ5BUINZ5AVAAXZ4JU6XWVXRAJE5AEZCJVP55MNQT2) |
| Pool Trust Me, a boss with free hands | [CCLOOJ2KYHUVEPES7MQQ3HAGTF3Q4CIEVC55N7QZ7HOOO4JKJPCVU3TV](https://stellar.expert/explorer/testnet/contract/CCLOOJ2KYHUVEPES7MQQ3HAGTF3Q4CIEVC55N7QZ7HOOO4JKJPCVU3TV) |
| Test dollar | [CDYWNGX3MXXE4F5OJEBPDSVERX2IRTHHPYCLNDX6TP3LZN4VSPNQON2L](https://stellar.expert/explorer/testnet/contract/CDYWNGX3MXXE4F5OJEBPDSVERX2IRTHHPYCLNDX6TP3LZN4VSPNQON2L) |

The safe runs the code with the fingerprint `b9f9ec8e7fcee4752ab2037b5fde82384ba7e917d86ce788196c7be24e0d2d36`.

| Who | What | What came of it | Transaction |
| --- | --- | --- | --- |
| Anna | puts in $10,000 |  | [b1a011…d398](https://stellar.expert/explorer/testnet/tx/b1a0111d9abfc3af0022f7bd3d03ff6eedda5866890a331c5720df8aeb8cd398) |
| Boris | puts in $2,500, which can only ever leave to his vault |  | [7e3e7d…d083](https://stellar.expert/explorer/testnet/tx/7e3e7dc27389a7b5e540fa12330871dcd974df6a8e02c12a111e13ee5c6dd083) |
| The thief | shows the safe a pool with a worthless coin | no: another price list | [0a2835…7229](https://stellar.expert/explorer/testnet/tx/0a28350774999e4d4691c85b56f191e463fa9d871216cbd1730ceb2666da7229) |
| The thief | tries to send the savings there | the transaction fails, and nothing moves | [e2745d…f26f](https://stellar.expert/explorer/testnet/tx/e2745d52a6cf1dcd254006b9d65c5f6cc329122d7a584905a026e0477e32f26f) |
| The thief | shows the safe a pool with a boss who can still change the rules | no: a boss who can change the rules | [4fcf8f…efd3](https://stellar.expert/explorer/testnet/tx/4fcf8fb28cf429030bc53521ef4d5c435edaf4a976b98f581e2a166c72f2efd3) |
| The thief | tries to send the savings there | the transaction fails, and nothing moves | [16de98…3f04](https://stellar.expert/explorer/testnet/tx/16de9886cddfa4c7266485464937f0e2fe1f9af4cc0126e3f413498b95c23f04) |
| A stranger | puts Steady in the window |  | [8461b5…a637](https://stellar.expert/explorer/testnet/tx/8461b5d8f8916c03b43393fbfe8faab486a71dd6318ea3c89e6558304ccfa637) |
| The helper | puts Better in the window |  | [72ab18…783f](https://stellar.expert/explorer/testnet/tx/72ab180bc8613383baadce346eed03df2770d1cf2cb2c4dfe5c3ea19fc99783f) |
| A stranger | points at Steady, a week later | 25% of $12,501.00 is away | [f8cb37…dd2e](https://stellar.expert/explorer/testnet/tx/f8cb3701174a918a76ac461b7c42c807ec291ff4a54ccdcc5ae1c5f15590dd2e) |
| The helper | points at Better, which pays more (week 2) | 50% of $12,501.00 is away | [d2a5ef…13df](https://stellar.expert/explorer/testnet/tx/d2a5ef2b6f66f621a908ff23f2cbdf468b37011dd8d9f0fae1c9f2bbe08513df) |
| The helper | says that Better may hold more by now (week 3) | 75% of $12,501.00 is away | [f89ee4…ff5e](https://stellar.expert/explorer/testnet/tx/f89ee44a67c5c2728ceec69993bc064e9cd1f5a919139dbc1c39da0e20d4ff5e) |
| The helper | says it again, up to the limit (week 4) | 80% of $12,501.00 is away | [f31a99…eda1](https://stellar.expert/explorer/testnet/tx/f31a9986242e65f891a2385cd9d9378ad66eb8fc480ffc41eff72899da38eda1) |
| The boss of Better | closes the pool |  | [306f37…8981](https://stellar.expert/explorer/testnet/tx/306f37228a07383603a2af76ffe058dc7c46ec42f759378f5bdf510cfc068981) |
| A stranger | rings the bell | 0% of $12,501.00 is away | [fe0f70…2c14](https://stellar.expert/explorer/testnet/tx/fe0f70f3ae9332ba9f23b8302e55870d6cedc2093b03558a04b2c9d9d6812c14) |
| The helper | collects the pay | $0.0001329, a tenth of what the savers earned above Steady | [e165de…f02b](https://stellar.expert/explorer/testnet/tx/e165dec607105dcaa9a07b10b8cc564d629090e40c81890774dc30235015f02b) |
| Boris | leaves with everything | $2,500.0003450 arrive in his vault, more than he put in | [17ee13…914c](https://stellar.expert/explorer/testnet/tx/17ee13f0eef771f68b4437e43fd04bab520ba0da7afa15d89827e266f6b4914c) |
| The helper | points at Better again, now that it is open | 80% of $10,001.00 is away | [8c632e…ac07](https://stellar.expert/explorer/testnet/tx/8c632e35d5e4b1b66904d048c28721fdcae65347f6ae15a4056231a14a93ac07) |

By its own meter, Steady paid 1.12% a year and Better 4.41%.

Added for the demo page: Old Pool, [CCE5CBQEXEV6OPJ5ONVBY4AXNTT7AXCZBYFKGM5UYWB2V7F7RA5RDMAG](https://stellar.expert/explorer/testnet/contract/CCE5CBQEXEV6OPJ5ONVBY4AXNTT7AXCZBYFKGM5UYWB2V7F7RA5RDMAG). It is closed to new loans
([transaction](https://stellar.expert/explorer/testnet/tx/e5e3ab037aaa42fdac8d090dbe836c5094c960bdea3da0f2b8b2b3cd063ffd66)), nobody borrows there, and savings in it earn nothing. "Move my savings
in" on the page takes a visitor's play money out of it and into the safe with one signature.

Added for the demo page: Sunny, [CBWDXKECEWTXQI7VFEX3VKTEF5DL3XNR2OLID4DCAAPLS5GG6RMIDFJP](https://stellar.expert/explorer/testnet/contract/CBWDXKECEWTXQI7VFEX3VKTEF5DL3XNR2OLID4DCAAPLS5GG6RMIDFJP)
([transaction](https://stellar.expert/explorer/testnet/tx/8c942e349193c42821b046d26c0f663245e44b480bd7cf13c6ce7ac77184526e)). It is honest, insured and pays the most. Its key is public on purpose: anybody may
close it and open it again, and nothing else, because its boss is a [contract with tied hands](https://stellar.expert/explorer/testnet/contract/CBRIWY2R3KQGQUJPESDDXOZ7FDH5A6TUJMGI2NNDVAFYO7H4XFDZKGR7).

Added on 30 December 2026: the pots, [CASGVS3YM5ML5LO4K6HHNLOWJEZYCVMO2IBLI5AFRVPI45DV64AWF425](https://stellar.expert/explorer/testnet/contract/CASGVS3YM5ML5LO4K6HHNLOWJEZYCVMO2IBLI5AFRVPI45DV64AWF425). They keep their money in the same safe as
everybody else. The safe did not change. The "hotel" that gets paid in the demo is an account of ours,
[GAYPSEEX37RJ3V2YDVFMAYW26LSSJNZZ4BUMWODAR6VYLECJUD2QP7X2](https://stellar.expert/explorer/testnet/account/GAYPSEEX37RJ3V2YDVFMAYW26LSSJNZZ4BUMWODAR6VYLECJUD2QP7X2).
