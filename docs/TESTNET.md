# What happened on testnet

Written by `scripts/testnet.mjs` on 2026-12-29 16:19 UTC. A week lasts one minute here, and a
place may hold a quarter more after each one. Everything is play money, and every row can be looked up.

| Contract | Address |
| --- | --- |
| **OpenSafe** | [CD7L2VJAZMH3JC5STSWO5BWSVJG3J2XYZUBXQXKGH7LPKLE7AYBWUJKK](https://stellar.expert/explorer/testnet/contract/CD7L2VJAZMH3JC5STSWO5BWSVJG3J2XYZUBXQXKGH7LPKLE7AYBWUJKK) |
| Maker of tied bosses | [CC5V5VNRJISYC6B37INZEE542X22GWHMXJEJX5VJT55HXROYDL2VYFHN](https://stellar.expert/explorer/testnet/contract/CC5V5VNRJISYC6B37INZEE542X22GWHMXJEJX5VJT55HXROYDL2VYFHN) |
| Blend pool factory (our copy) | [CBIMXFVOCOAF2J4ZGYFK5PKXSLU6Y7POO7CATU2RN7KJW5VWODQXMAX7](https://stellar.expert/explorer/testnet/contract/CBIMXFVOCOAF2J4ZGYFK5PKXSLU6Y7POO7CATU2RN7KJW5VWODQXMAX7) |
| Blend insurance (our copy) | [CBC6VG3A5MX7DX3RCUAFSFBNFG7SSV4XF4MHUTRM6BXDQVV33Y5YZJLM](https://stellar.expert/explorer/testnet/contract/CBC6VG3A5MX7DX3RCUAFSFBNFG7SSV4XF4MHUTRM6BXDQVV33Y5YZJLM) |
| Pool Steady, the yardstick | [CDNK3DZLQ66ZJNJYDASMKKVOXBOD524M2ZCRHJPOM76VNVLQYF36GOMO](https://stellar.expert/explorer/testnet/contract/CDNK3DZLQ66ZJNJYDASMKKVOXBOD524M2ZCRHJPOM76VNVLQYF36GOMO) |
| Pool Better, which pays more | [CDAIY2OUWONM37EKDVJRAEZ3OSAL4HC4JUDZ7MAWF6G2EKVULTXAHE3K](https://stellar.expert/explorer/testnet/contract/CDAIY2OUWONM37EKDVJRAEZ3OSAL4HC4JUDZ7MAWF6G2EKVULTXAHE3K) |
| Pool Free Money, the thief's own coin | [CBPWOBS57MHJMYKJPXQTIR6WHT2F3M5LCYBYJXKQH5FQPDLL5AI72PEF](https://stellar.expert/explorer/testnet/contract/CBPWOBS57MHJMYKJPXQTIR6WHT2F3M5LCYBYJXKQH5FQPDLL5AI72PEF) |
| Pool Trust Me, a boss with free hands | [CDVF6ZPZCMT2HBZJXVOM5SNY7B36UG4HH6JXX2TVID4BPEYW7E63JPKM](https://stellar.expert/explorer/testnet/contract/CDVF6ZPZCMT2HBZJXVOM5SNY7B36UG4HH6JXX2TVID4BPEYW7E63JPKM) |
| Test dollar | [CB3XUGGJE3SJO5R6W3PFDGLRUUHTCO3ZZJIRNSCUB3O33BDB5745OJZT](https://stellar.expert/explorer/testnet/contract/CB3XUGGJE3SJO5R6W3PFDGLRUUHTCO3ZZJIRNSCUB3O33BDB5745OJZT) |

The safe runs the code with the fingerprint `776bf64883becaf3a718db8e0c62e496c7818a93700a31e2cc3aee0d0d874b0e`.

| Who | What | What came of it | Transaction |
| --- | --- | --- | --- |
| Anna | puts in $10,000 |  | [056977…84b4](https://stellar.expert/explorer/testnet/tx/0569774e5ab8406dec71f5f7ddcef86621ae32dc472bcc34c26fae62887b84b4) |
| Boris | puts in $2,500, which can only ever leave to his vault |  | [a25f42…1ab4](https://stellar.expert/explorer/testnet/tx/a25f42397e1f7ec0d714fe264be0cf074bc9299975246c18b8bedb3bc4291ab4) |
| The thief | shows the safe a pool with a worthless coin | no: another price list | [068ffc…aad4](https://stellar.expert/explorer/testnet/tx/068ffca0004c985b1f7669bdb9262a6566db450635d87d99253d1043e4ecaad4) |
| The thief | tries to send the savings there | the transaction fails, and nothing moves | [12c728…91ad](https://stellar.expert/explorer/testnet/tx/12c7287deed4bc894c51848fc617f4bcb13472967ed301ea58614e22c78191ad) |
| The thief | shows the safe a pool with a boss who can still change the rules | no: a boss who can change the rules | [fb8cdb…bd44](https://stellar.expert/explorer/testnet/tx/fb8cdb66c9ac455c7d49726779aa81be94a73a9476cdc086b938bcd178a4bd44) |
| The thief | tries to send the savings there | the transaction fails, and nothing moves | [a16a39…1b0e](https://stellar.expert/explorer/testnet/tx/a16a39bfe0f201611aed78ebff1dd965bb542f32d4cce3f21959761e7aaa1b0e) |
| A stranger | puts Steady in the window |  | [8a8caf…d83f](https://stellar.expert/explorer/testnet/tx/8a8cafe2b0fa0b13a94586211689f01cb1cc4c021eac46b36a82407b8bd4d83f) |
| The helper | puts Better in the window |  | [7c500d…d3ec](https://stellar.expert/explorer/testnet/tx/7c500d29b922490185242e5f30a06505b0f63d98952e4c221b2b372d4cb0d3ec) |
| A stranger | points at Steady, a week later | 25% of $12,501.00 is away | [dadf72…564c](https://stellar.expert/explorer/testnet/tx/dadf725786ae84768e60ea80744310d9f77efe236f43a6ccdd4c9c7e965b564c) |
| The helper | points at Better, which pays more (week 2) | 50% of $12,501.00 is away | [7b77d7…ef2e](https://stellar.expert/explorer/testnet/tx/7b77d7f3b702960a45a60371e4e352f9471b1e60573f8cb31195f8c90217ef2e) |
| The helper | says that Better may hold more by now (week 3) | 75% of $12,501.00 is away | [0b7ed0…d63c](https://stellar.expert/explorer/testnet/tx/0b7ed0da8ff94a32db626dbe31d86fe6d1ff5dab9c739c7c3e6f67cdcc81d63c) |
| The helper | says it again, up to the limit (week 4) | 80% of $12,501.00 is away | [d1c87c…fdbd](https://stellar.expert/explorer/testnet/tx/d1c87cc501a864a70d68f0df3a5299d85f3426350c7ab9c7d63e19fd15cafdbd) |
| The boss of Better | closes the pool |  | [5f2d4a…dd59](https://stellar.expert/explorer/testnet/tx/5f2d4aeb12fa29be4f5229c12fbba1d0de52f6e7e55b331d4824bdf6839fdd59) |
| A stranger | rings the bell | 0% of $12,501.00 is away | [4b537c…106a](https://stellar.expert/explorer/testnet/tx/4b537cfe1ae3acb4eb2466723431ad8144fe0689f633140698f22beb5c41106a) |
| The helper | collects the pay | $0.0001329, a tenth of what the savers earned above Steady | [59b86d…c0cd](https://stellar.expert/explorer/testnet/tx/59b86daafadfc6adc5764a24368f780581f843e6c866ca38f12e1996d3bac0cd) |
| Boris | leaves with everything | $2,500.0003450 arrive in his vault, more than he put in | [ca7b4b…0739](https://stellar.expert/explorer/testnet/tx/ca7b4bb696546dd57f313ccf1c0c646a2e8ad596d16a537ad51b167cc13d0739) |
| The helper | points at Better again, now that it is open | 80% of $10,001.00 is away | [24b4e5…a910](https://stellar.expert/explorer/testnet/tx/24b4e52046db677d1f58ba161edbdfe6404ef251ef56b7e61f0c8e5ce42ba910) |

By its own meter, Steady paid 1.12% a year and Better 4.41%.

Added for the demo page: Old Pool, [CDNXFJX7TYEOWWXEO7OG5MGX36AVXJTH43B2DVDW5KYMM6EEISJKFIYD](https://stellar.expert/explorer/testnet/contract/CDNXFJX7TYEOWWXEO7OG5MGX36AVXJTH43B2DVDW5KYMM6EEISJKFIYD). It is closed to new loans
([transaction](https://stellar.expert/explorer/testnet/tx/175119b25142651cb6fcdb204ac694cea8214b7e8a666612405c4efec93213c6)), nobody borrows there, and savings in it earn nothing. "Move my savings
in" on the page takes a visitor's play money out of it and into the safe with one signature.
