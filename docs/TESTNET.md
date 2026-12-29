# What happened on testnet

Written by `scripts/testnet.mjs` on 2026-12-29 16:07 UTC. A week lasts one minute here, and a
place may hold a quarter more after each one. Everything is play money, and every row can be looked up.

| Contract | Address |
| --- | --- |
| **OpenSafe** | [CCOPY6TIIHZFF36BLDDFEJIIBS3LMGZ26UKYKQILP56JNPXXGMS2EFEP](https://stellar.expert/explorer/testnet/contract/CCOPY6TIIHZFF36BLDDFEJIIBS3LMGZ26UKYKQILP56JNPXXGMS2EFEP) |
| Maker of tied bosses | [CDOH5RLZ3CQZ2OMXLBOU5QFYS2LUE5WPUBEAQC6VTNSHLXYZ6XQUWRQH](https://stellar.expert/explorer/testnet/contract/CDOH5RLZ3CQZ2OMXLBOU5QFYS2LUE5WPUBEAQC6VTNSHLXYZ6XQUWRQH) |
| Blend pool factory (our copy) | [CDIWQNQRBIK4UQZAY5K6GKIZISA2QBH46Y25PUDZIZFSKLIWVHWIDEHY](https://stellar.expert/explorer/testnet/contract/CDIWQNQRBIK4UQZAY5K6GKIZISA2QBH46Y25PUDZIZFSKLIWVHWIDEHY) |
| Blend insurance (our copy) | [CC4HH7SJ3W5D5SZ4HBOXK76D3IYKAL66GMBPYBTKC2PPNNV4OGSXBGFU](https://stellar.expert/explorer/testnet/contract/CC4HH7SJ3W5D5SZ4HBOXK76D3IYKAL66GMBPYBTKC2PPNNV4OGSXBGFU) |
| Pool Steady, the yardstick | [CDDXXOMMJWY2YM7O6HQ2BCGJWKGHV2J3TUAGJNBQDZGJMVZHISNY4URA](https://stellar.expert/explorer/testnet/contract/CDDXXOMMJWY2YM7O6HQ2BCGJWKGHV2J3TUAGJNBQDZGJMVZHISNY4URA) |
| Pool Better, which pays more | [CBXS2RPU2RYNC7YIRKLRDDGJ2PQ4O43IRJ2TRFZHZUWP5USOX5XBTICR](https://stellar.expert/explorer/testnet/contract/CBXS2RPU2RYNC7YIRKLRDDGJ2PQ4O43IRJ2TRFZHZUWP5USOX5XBTICR) |
| Pool Free Money, the thief's own coin | [CC6LRGTGUYZY3Q47ZHRKOI76REHKRBCOFLH4KKJRXZKSZ6Z467CVAWPQ](https://stellar.expert/explorer/testnet/contract/CC6LRGTGUYZY3Q47ZHRKOI76REHKRBCOFLH4KKJRXZKSZ6Z467CVAWPQ) |
| Pool Trust Me, a boss with free hands | [CBYX6B2TBRFMG2NIETIRI3LX7JDLLU4JXNCV57IKKP6JDMNM6XWPOB26](https://stellar.expert/explorer/testnet/contract/CBYX6B2TBRFMG2NIETIRI3LX7JDLLU4JXNCV57IKKP6JDMNM6XWPOB26) |
| Test dollar | [CAIAV2G27OYSMSSVG3IHSRMXVJW6D4E5IAAJIUAHLZDN23HHMEV5VK2C](https://stellar.expert/explorer/testnet/contract/CAIAV2G27OYSMSSVG3IHSRMXVJW6D4E5IAAJIUAHLZDN23HHMEV5VK2C) |

The safe runs the code with the fingerprint `39c0253832ce8b96f7399775ce7cef7b6638004c58e3fc4e0958eaed3417bd01`.

| Who | What | What came of it | Transaction |
| --- | --- | --- | --- |
| Anna | puts in $10,000 |  | [5a70e4…c838](https://stellar.expert/explorer/testnet/tx/5a70e4e60921fabead3a95a11e84b2bdd7f6192d0935c1a9e1b6ce37dde4c838) |
| Boris | puts in $2,500, which can only ever leave to his vault |  | [c09bf2…1111](https://stellar.expert/explorer/testnet/tx/c09bf219c329f40797dfa6c4a2c245690d1d30994a9d003c55262fb78b281111) |
| The thief | shows the safe a pool with a worthless coin | no: another price list | [859be4…eb17](https://stellar.expert/explorer/testnet/tx/859be47c91a095f05180aa8cbae1ceb386e9b283337f1be93e814a1f61aeeb17) |
| The thief | tries to send the savings there | the transaction fails, and nothing moves | [7ae528…a343](https://stellar.expert/explorer/testnet/tx/7ae528a54d1e0853993a2c446cf47480d9cfd0beccfb892289388b323feaa343) |
| The thief | shows the safe a pool with a boss who can still change the rules | no: a boss who can change the rules | [26ef1b…54df](https://stellar.expert/explorer/testnet/tx/26ef1b0995f93529e6784a14b7fffbba569b6218bea23b92829e443d8fc254df) |
| The thief | tries to send the savings there | the transaction fails, and nothing moves | [208c20…33dd](https://stellar.expert/explorer/testnet/tx/208c2083612ba8006eb655db5973611ba2583d9db15c14d71d701962426633dd) |
| A stranger | puts Steady in the window |  | [d345bd…ba5d](https://stellar.expert/explorer/testnet/tx/d345bd235785fb00cd61b3390e839bc35451319b2eeba147f6a6e416a7edba5d) |
| The helper | puts Better in the window |  | [735ab7…edb2](https://stellar.expert/explorer/testnet/tx/735ab7be42990576b1eccb84bf28c4b8fd954e8228b3f32654bcee7f5ec0edb2) |
| A stranger | points at Steady, a week later | 25% of $12,501.00 is away | [0dc9aa…0392](https://stellar.expert/explorer/testnet/tx/0dc9aa8db3521dfc7c0b6aedc3c569640fd8736e177ded68a9e76c48a14b0392) |
| The helper | points at Better, which pays more (week 2) | 50% of $12,501.00 is away | [e63f09…0589](https://stellar.expert/explorer/testnet/tx/e63f09e480076fddb1373c8302b133b1c3025187b52e0dcfc556704187120589) |
| The helper | says that Better may hold more by now (week 3) | 75% of $12,501.00 is away | [00f1b2…cf1a](https://stellar.expert/explorer/testnet/tx/00f1b2b95ba9c4265bfa8382a636db5a67a3b7d913b8121508af72d43f44cf1a) |
| The helper | says it again, up to the limit (week 4) | 80% of $12,501.00 is away | [f53ce2…6c31](https://stellar.expert/explorer/testnet/tx/f53ce29c232857c8113f488f47e0a43a437effc9004dd4f6bc5439e026ef6c31) |
| The boss of Better | closes the pool |  | [941968…a3a6](https://stellar.expert/explorer/testnet/tx/941968e0cc89b81815c1389332584ddd81e16ffef90c65c9df885445f968a3a6) |
| A stranger | rings the bell | 0% of $12,501.00 is away | [4c759e…a544](https://stellar.expert/explorer/testnet/tx/4c759e87e23a2993bcae6646b613dfe4daac9806c5fd5eac063365b3737da544) |
| The helper | collects the pay | $0.0001329, a tenth of what the savers earned above Steady | [4c49ca…9adb](https://stellar.expert/explorer/testnet/tx/4c49ca5daad60d9229562b0d5da349fa90a369c61bb4097cdc4e29fd40649adb) |
| Boris | leaves with everything | $2,500.0003450 arrive in his vault, more than he put in | [c95cc1…acf3](https://stellar.expert/explorer/testnet/tx/c95cc1342eb6fc131abd9de772b4508f8059a7d0443ffd053a0e67a3af09acf3) |
| The helper | points at Better again, now that it is open | 80% of $10,001.00 is away | [82359c…45cd](https://stellar.expert/explorer/testnet/tx/82359ce9e4d8ce4780ebd36adf4d3134d651205197d423aff6ab7142d76c45cd) |

By its own meter, Steady paid 1.12% a year and Better 4.41%.
