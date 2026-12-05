# Recreación del repo: purga V6 por la vía 2 de `CAMBIOS.md` (2026-12-05)

- Fecha: 2026-12-05
- Orden del dueño: medir el peso del repo → al encontrar el acta real alcanzable,
  «recrear el repo limpio» con `filter-repo` y purga total, ejecutando hasta el
  borrado del remoto viejo sin parar.
- Base pre-rewrite: `main` `11614a1` · Post-rewrite: `main` `cd4557b`
- Punto de retorno: `backup-v6/molde-suite-PRE-RECREACION-2026-12-05.bundle`
  (96,7 MB, **todas** las refs incluidas el tag y `refs/pull/*`), fuera del repo.

## Por qué había que recrear, y no solo limpiar

El peso reportado (32.715 KB) no era el problema. Al medir de dónde salía, la
historia del repo resultó ser la segunda consecuencia de un problema primero: **el
reverso del acta E-14 real seguía descargable en un repo público**, con firmas
manuscritas y cédulas de cuatro jurados. Verificado abriendo el blob
`96f2dea5` extraído del propio objeto git, no por deducción.

Superficie medida, ref por ref, con `git rev-list --objects <ref> | grep <blob>`:

| Ref | Alcanza el acta | Qué más contiene |
|---|---|---|
| `refs/heads/*` (9 ramas) | **no** | — |
| tag `post-auditoria-remediacion` (`2d531f4`) | **sí** | 26,3 MB (80 % del pack): la línea pre-rebase, con 2 blobs de traineddata de 22,4 y 17,4 MB |
| `refs/pull/*/head` | **19 de 24 sí** | los commits pre-rewrite de la purga del 2026-11-27 |
| forks | 0 | — |

Los SHAs que `docs/CAMBIOS.md` declaraba *«irrecuperables: `git cat-file -t` falla»*
(`e676e9d`, `dea5093`, `b4f44c5`, `f681da6`, `12d172e`) **estaban vivos** en
`refs/pull/{3,6,10,11}`. Es decir: la reescritura de `filter-repo` del 27-11 saneó
las ramas pero no cerró la exposición, tal como esa misma entrega advirtió en
«Lo que esta entrega NO logra». Como `refs/pull/*` no se puede borrar desde el
cliente, la única vía sin escribir a Soporte era la 2: recrear.

## Lo que se purgó y lo que NO

`git filter-repo --invert-paths --paths-from-file` con:

```
regex:^apps/molde-studio/templates/e14(/|$)
regex:^apps/molde-studio/public/actas-e14(/|$)
```

Dos notas de método, porque una de ellas costó un intento en falso:

- El separador de `paths-from-file` es `regex:` con **dos puntos**, no coma. Con
  coma cada línea se lee como ruta literal, `filter-repo` no falla: simplemente no
  purga nada y reescribe igual los SHAs. Detectado porque la capa 1 de verificación
  (`git rev-list --all --count -- <path>`) no dio 0.
- **No** se purgó `apps/molde-studio/public/tesseract/`. Un primer intento la incluyó
  leyendo el comentario de `.gitignore:80-84` («Igual que Tamiz: se generan, no se
  versionan»), pero ese comentario cubre `public/vendor/` y el `detection-worker`.
  `AGENTS.md:341-349` declara esa ruta **«excepción única y deliberada»**: es el motor
  que sirve el sitio estático por mismo origen sin jsDelivr, pineado a mano por el
  hallazgo P1 (el build `relaxedsimd` que tesseract.js elige solo importa
  `DotProductSSE` que su propio build no incluye → `Aborted` en ciertos CPUs). Queda
  intacta: 5 archivos, mismo árbol.

## Verificación en 3 capas

1. **Paths:** `templates/e14` → 0 commits · `actas-e14` → 0 commits.
2. **Contenido:** `git cat-file -t 96f2dea5…` falla. Cédulas, nombres, el código de
   verificación y el serial del acta no aparecen en la historia de `main` (escaneo
   literal, patrón por patrón).
3. **SHAs viejos:** `2d531f4`, `e676e9d`, `dea5093`, `b4f44c5`, `f681da6`, `12d172e`,
   `fba5037`, `11614a1` → todos inválidos.

**El árbol de HEAD es byte-idéntico al pre-rewrite**: 672 archivos, 0 perdidos, 0
añadidos, 0 modificados (comparación blob-a-blob de `ls-tree -r` en los dos clones).
El contenido actual no cambió ni un carácter; solo cambió el pasado.

Tamaño: `.git` de 34,7 MB → **12 MB**. Checkout sin cambios (22 MB), porque los
assets de OCR se quedan por la razón de arriba.

## Lo que se perdió, dicho con el nombre

- 24 PRs cerrados con sus hilos de review, y las 24 `refs/pull/*`.
- El tag `post-auditoria-remediacion`. No es reapienable: su commit (`2d531f4`) es de
  la línea pre-rebase y no tiene equivalente en `main`.
- La branch protection de `main` (`build`, `checks`, `deploy`) hay que re-aplicarla.
- 1 environment de despliegue.
- Issues: 0 · Secrets: 0. Pages sobrevive si el repo se llama `molde-suite`.

## Queda pendiente, no cerrado aquí

- **El serial del acta real (`<serial-acta-E14-p2>`) sigue en HEAD**, en
  `docs/benchmark-v3/RESULTADOS.md:161` y
  `docs/historial/2026-11-27-benchmark-v3/INFORME-SALIDAS-ESTRUCTURA.md:125`. Es el
  número impreso del acta, no un nombre ni una cédula, y la guarda V6 no lo cubre:
  `scripts/verificar-dato-personal.mjs` comprueba rutas prohibidas, contenido
  idéntico al material retirado y cédulas, pero no seriales. Decision del dueño
  genericizarlo o no; es un commit normal, no una reescritura.
- El repo viejo, una vez borrado, corta el acceso público de inmediato, pero GitHub
  retiene los datos internamente para recuperación. Si se quiere garantía de
  expulsión, el ticket a Soporte sigue siendo complemento, no sustituto.
- `REC-2026-0157` sigue en 6 rutas por la decisión ya tomada de conservarlo por
  trazabilidad.

## Mapa de SHAs viejo → nuevo

Las 131 citas de SHA que hay en `docs/`, `lessons/`, `AGENTS.md` y `.agent/` apuntan
a los SHAs de la columna izquierda. En la purga anterior el `commit-map` quedó en el
sandbox que ejecutó la reescritura y se perdió; esta vez se versiona aquí.
```text
008d9f917b7493bcb84ac2b2002c95cbf2c0f4d7 d57d4093ed33009bbcd16345f6a0a912384bfb30
0544cfa2165ba1ced5ef69ce446d3eb539eda354 f686da869cd4fa8b0f8a7206c4fcecd97a0e5441
080b10d619f65332fad6617c6b67972c0dcdc980 e7f4aabe66040d24f87bc7e39dd91d226e62b798
0cb9b89a798848b3559205949a157431fe00f79e 343bd6e6c6176f6a2cdfb1aefa94b80f613ff042
0d9d76b3669a0d1f7f5be84edac57dae01ae579c da15de54695fb2b3c5e94e7d24424ffc2fa9c9b9
0f67a6737bf631f9091c30806fa5e678e6b82e4a ed7f25f19d942ff5a31386668d54f21a4557539b
10b305c81a646c7ab39c323e3cbafdac22e61df1 12fb5d553360861157bc35773dc3e8d0a0ecd711
11614a11a674ecb178c14df15877b0dd05633e27 dbdd98027eac60a09083e110b3f670db66785534
12c99ef7f396e2539405eb6cbb5463d922df6ef5 d1efff8b04601e1ee1942f77c5473702085ccaf7
12f3cc85af4453d941864c2380e18af5d6b1f588 c667975680dbc94381b4447d1afdb562495123ac
1308a963f5bd3baf1b35fdbedc61cdbb0a6182ab b682960b767fc81c07a8d25d3097114f4824024d
130c35aad0de2136da2b2a38d9a78207bc2db8a9 0ee1af2b3c4675321ba56de34a5cc9454d1233be
1368653459056f2bfc78e51d593900259aadf9c4 f5645947298c34762b4421d60aac99e48d1474b4
153f0f3d16a1e0db706537ddcb0e4054ffca0ddc 06c26223cf9a0818a95d6065fcbdfe3e6bf4711a
1576e30b6d20afa9d2d7d1a02668e1a532b34d3b 3d3c4a6ffdc11d7eda04865f89f3662fae9d0807
169ef0e463dfdf93c2a73b0e02dcd6c6f1758eaf 5cb4c4a432acc158115eec60fd3cc185e1234ee9
193d77bb2c3821597b8ad63f4c633815ab8a158e ed08b4b9e504247fc14e7b10494a1d6cb21418b1
197ca0808c0a5736c4d0f010282a87cc2e0cd914 6b746b4576295c8051a5f1388eaf9e69495e7a4b
1d6026974e68912b5a124d56e41d6e8e1905b654 176e9c54cebb28bc5b788b1f8111e693755371cc
1e8283678f0050ba9c94eb9753cc4ce7f9925adf 0127ab17f12ab63256813492ec0eb8fda8e6d206
23f70ce2ea156783556a84d450d4bf3c7c689854 96c7c34463df988a75f60ea9e255a3286c047acd
25fbf79a879436dd60b81bc6bdf4c9458bcf93cc 02442c39aadb805c8bfde48399e18764d7b335fc
260b21ac99679d693ed3cde048f4962363bc6712 3065399fb971743135c3166f959b1d00248ee159
26b5e2c6b7029f5ac7e266cf0a651fb6930b9236 53b82063644c0b5ff1c1f0b6042503422c4dfc9a
26fe7358f9d0c35926de1725c86c480eb0457fb9 2aaae3f5871792ca57bc83c5f22ce63dc2cb7507
29412dde45b244e25fe960a6a18b910183b37dc8 acf73d965d935137b61d31be2fe7829e2ff24a09
2b7bd47b6e3c0c1a473454367ee6145824321ba9 403b6f2804aca5d0f880564689d25b7edbd0ef55
2c9c2aa6d0454f9fcf8415cb3e96406db7d0f29b 9f55faf6641499ad230a0368fb7c2e3078d71c23
3388ba2de7546ea1018d5747b79a1f206c9faf48 b7f521c272afe96ba6bf70daec66172e5b32e885
38ae87c670c5c86045fdfe358a5920525142b03f d56607edc2f4e3d668aff9ce16ac1f0e8fd26f9b
3951196c3950ec65d7e51e3e984d54b627e7631f 9a7a94133768fd56e8fc47fedc59450e48303e94
3978e9faa002098754922f37c2c54026d782ce71 bf040ec46b95c201c374065c771b571026de6887
3e48056a4ebbe2b687928b7e4bf2f5901982a0ae 78a19a53ccde49dca0e69df830cf06c64b79a6d5
4080e1f6e0df5a3e3fea96a1930fd7e4180fbe52 537457b4040eae39e18659c04def49c094d47bda
4168a0835a2a8bc51d6d3c3ec452171434d7fcea 7b3fd8b16984201e95cb4bfc70b14b8d31ff914a
43b08ff1a3c05f63f581912baa6b45a92cd0614d e4738e264e988bc35b56413fda988a340901b21e
451573cce23193cc2adaf7a69d719840fdf032b5 df234094554018571402d4b1518c9cb714ca06b0
460ccf2e0afe503e058914df1df4990a016a2c33 e673065ceb5714f35ad0387e4eb69805d08cc56f
48e810e821706a8061fcbbe8820be281076b79a9 c8ed180bf5fdacf57950426864065f0a454f2540
49c30f603c1ac0e9f3489a98d9cb353883e06599 98b8b5f8b67c9e78c2d86c76dc772a5bac2b000c
4abf0120dd6e58a1b89f8c71cc637fd0530d2e5c f86502b99c063b04a4a0cdce66d2f3c59d318a15
4b4c9b6177cbc62c1aa3923c7078274d6362083b b41df774b7972a60270ae7bc9c803188eae3ff44
4c98bacffbf53f0dcb007194752f1df7a112c953 01cac30a9cba8520d56725e0ebdaba8964e7e7a1
4f3b7246801e1fb9117bc23660f533dfe6b113ea 8520e4ce0996a6a2fcf3fc50e96d756bcbcbdc44
50b3fe38a25a81e5183efccbed8096eabde7709d 006607abe2dc6fefbe002201e3b31f8f2ed653e0
54b681a0c7150b4ea28de44632fc5995ac1ccaf0 be7a5e52e1a8db0aab2d9ddd3224437dadfbeb52
59f384708bfdc2d4305b99538ca320b5a0766e52 dc04b521930f198c99ae3c83f26fa899304c2644
5af74afba53e05d59aefe84cf0dc37757cd72199 1e5bbfc7e0cbaec26cfebde8e833809449955e53
5b6b7b10b402f4d041550ae7afb287f85e58316f e0ef189fecb44d3932bf42c2ab20c60deb3fd2b5
5b896a728a8c273e7676fac803dccd5a62d6fa01 62c1cc4b4bc6f7cca89a4b174cb76e0da9a14057
5cb39cf03d6469c48eccf7b4ca5e3ea340d9a3df d1751dc10614deec8243b9ce24c76581e14f0185
5d03855138ba9aba4ccc85d1c1de9881bcc6ee44 258ce9f83c31efb50a6622fb6e20a70eba9fd7a4
5d9353ff15597aa6508b52805682ed0f12302d21 6032c9488fc1ecb0e9b8cd94ec9574dc062d6262
5e1ad395c97fbf90ee4ba5eec2b170aecbabe4b2 8fcc485cea454101bb1147dcdb45302091769890
5e276d5df3f87f20315bed6ed59fd6aa290280e9 49d8ca634c11016d4be2b6342228499a39d5c4bd
5f6d531394eb489e322715f77b3d7ff282881515 f494f5399318b5250fa41ab1b9ddb88c68770e29
6252ccca22b28898c54db3669b828b308edca1fd 655bcb92e8ff9f7d01a5e4e3e877e55a2911327c
64e6711dc81446ff9e097f99262e1d78d4583f20 9de7f923bd6fc2642b48a4524c83e2e9c5129e1b
6730c2c817ce043c401c14bb31c86335cdf986d4 4e133172598a27383056b94facb27b4f5736a23c
67ae22e890be27258d05675432152466b94f39d8 5ea90ea5ab3d6c4955f9a3887bd378708f72e8b9
6915fff3b6cdf80fa8829da60f0b9e2d62ad04d5 59200f7b02948af626559580b057f74875a79fcd
6a3397e2cc60c31123b966358f29e5b38c2e8d02 28d788116f27e2d07db7379d20407e1ddc544d04
6b1cab9fffbe9bb97b34a5445271f459e3290ddb 29cd49f499aa00b4309aa7ecf13c227488fb84d6
6e60d86bec3fa5d6d152357d67e7c672aaa379dd e13341087debb4d5e24987bd67baf7167f8da5e6
70a6c2450cdd9b6c89da4cf42dc171cbe25cd6c9 a2b5bf2f2e2c4d68b0fe3e13579320f972247296
744d0064ebe4f9f84a276986fd1245eeebe9ac2a 0bf9a0d3706976084dec2a9a6afbf722e6938445
74aaa861b4e73e00978a7c359d18974d2c25655f 4f4ebaa7ab18a1503ebd07946e3340cf1551fcd9
753260519ba7c0ac45a5db4d8bd39a61388626e6 08c6b9d6cf8900acc0efc0b1eb5d8cbb5758349e
7537e1ae6ed1ae8586a796e8c56dc0ee80dcb781 33252cfc9c5fec9cbee37e882444b0fb04b19019
756726349f3fd73515d666386439d7198b55fa01 58340e8be2bf750b6b2b1dbcdf862e7e11d3ecd8
77d62befdcb72c0ebdcb68aa5dd63045129f7bba 9c420927634dcdd424ec852be6fbb8ce1541da53
7ad519c3e97ad8bae36ed758aa9c796c588a5f99 8c443260ea20fc7cfe719d90f1483f74ed6bede3
7c164d58f8f9af1b86554c97d6577255d7fc4b90 efd9e1ee2ab14a37d3227a468638054ce0faee83
7ecfc2178a151f9e2aa4bb3514cc7cefec1c7856 555c8ae8ec9ad2e71865b96c54744b661afee3d5
7f583d89e7bf4a2082529342d49bc2a1111298ca 76e7d7fb8cb1c5c978ad7f28bfda1631dde7d72d
8080b54937ea83174d729b9a65c380cda879e12a 8573a2f9578f531d8ef04d1f4460faf4594c16a5
813b07ebb73eccbd8bc74581687d31a9f82546ad c21af997b7e91d1525c35780307590b9197f71b7
82291691cb5c40794977bd0d707d2345fdd10373 1364b2a178ad936f699fda82ad02250c320708b8
82eece2a2ef86e0d7940a46c536ee8832de6b74a cecd759ec340ed080903a6a76dfb78e656336d97
834345007f5a1634f58f55bbab76fc4f4f59d2bf 3f2dc4031e725a28bb447878a8fd4dede37dd686
84d1ad1f13de64dfd23a120cd291aff6f884b95c b5a7d4c564dc7a0e9eeaae4c3ddfa104a1ba1087
89c375d5720e90d1cb6e93696b82ac6ef75b4af5 d01459839a7745f3228102e9a534a8613904d33a
8a3a82b7c7be1f67036da153373d905b7642afca a8dccb5a3d341ed2b7f57895bb363d645e199b28
8baf5b03785c36c88a476284441cc111ece84a39 d96ac0470a2137ec057ea1604b3ef55a57859bfe
8e8f4107bb141e7708ddb6de335769f52b780958 2c7ec8fdb5d79ec30f1fcfa2ada30f5d1c998716
907684a59dcb83ae7ef34f4f56b832058b73db22 a92be236a062fc086699018f5713bdf0067bea07
90f36d541fafb0d7ddddd2e4b4e46b77c89d71ac 52b11e640bc4db71fe55d8ab38845c72d6150151
9134f2f582f3d72a9cb63f0581493c7a01cc3cb3 15ad503c5d78d3e4035a563ee625a4276b98df09
96d61ac34a68d3b1174b13b65db803002ce09978 fe475c5910030ecddf23f352b8a5d113a3a8496d
9728610af3fa1a3cacd53f0468445e2f72291c07 42ee3dd6c4803908c1a998d043ed9d85281626b5
97e5d535dcf47e3937ae509054ae17298a39a836 533193a6d4b428fc5eea155df1dac9666afb47fa
98592447aaba09723785043a74d8e354c5882906 a25529fdfc93e5f14a384c9569a816aa249530e5
98ea895496197a3d1cd2ece7c35389642333756c 7aa724ddb1efc22f03bbd3024d5aa09e21ed64e3
9a292ede334e7825a68d96dc855bd29be696b23d 8ac741ef96489c737e4a01ec57bf2011009dc42d
9aa985b1b77656acedffffb94a19a2d0d00f5609 9ef324c3ed4a495effbe59e5b783c0ec5d03b0d4
9ae11f39c86299c4a530e28dffd16dca48ca8379 03736c4409b6ec47a2c642ebd2b015acfe796320
9b1c9f545000a6cd2cd4dd6a817b80de8344e3bb 0b045bf81102671e41a3dd6913f73e4f8421bf25
9bbe887c299dc207d39787df0cc596c90c7179db 15830e1b9f0470f81ad62deb18c6ed5430e15f26
9bbfe9e9e8446898738bd76b92532cbce3b86aba 92a83da7968704fc5abe315f8f42b3ba8813139b
9cab790a0de3b92b5e31128ad867b82658dec264 28ce38a7fb08bf8d0533f52c04e3eeb15212f86b
9cd5bdca4c10500fd99dd7d0414a919958450229 147095a70fb8455cac4904e55f951cce2adfe4df
9d267eeb59597100d1ab211e6a3e17c663b65ae3 7249d5ac0ebff0be73c615b673e25689fde37857
9db90c52ba2ef4d1a6f70919c70e09de87553f86 b23b80494d72c7c60e82638711057e146af34c4d
9ec0b4ea987ff70ac0433783fc271697cc1a86e4 8547d782ae1af61e6b896ef4d83d84da441387b7
a08a4a1628a04cbcb7ef1bfecfc2a857e59fa595 52b61febc695befbe861a656e54e2bc13b1c0c1f
a1d8c32b2707cb9c1d937f9b63b5788ded4a9770 264d6e4b6591f95b3885dfee1e7788916328ce67
a21623a9cf04d6e5f8a62f8946cd165cbc4f1166 9806e5c08a31918a56e3189badb0c658888e6e20
a55516e0e1cd68ce4df6eef159bd1204af921696 f9d12daa4c2c448dd75f2caa32c68a4271470ab4
a93c678918939eb5b3f15f2f230e200f00450176 f201683779848de047f84600a0c02f3e45d2908f
aa340ecc65391b3a7d4156f743142abb6f563205 93cd0f6b5f56b314624d2f3e7fc08372451b9d44
ab14ef0714017065005e5805e9d19df5953c404c 30f70dd15c29dd31739588e60d81479906ff661e
ac58b1131410683ae0603485899eba6d94f83e20 f9b87e85a422a4ff2238c3e8a4c6278d82660856
ae139597cc04bc29cfb3056cf6544aedf404ce33 5fe251f2da091777f5512499bd3c485fd7c5d65f
ae7c7bb42945d177fbb24a448ced234a2cd534f0 631835cc2bda12eb6c093dfe1419461870e525fb
af6f6469ff6ea9298de3e1c214dc3af37a7a3d81 fa681bb1c9bd7a83890934f698aa80ae949b3251
affb48d3db6659964815e04c7ccbc25525edd038 c845fc5ef8ac94ef9a3aab623624a0087d6c814c
b361c02e550498aa5810c688a1f760ee460f8221 fef5d1a4b7780bb0f180ac1c410540c8d5b45c95
b39e3da636199cf128ca217b7e3b2f5c1d05d7d6 41a4446c104030f541bef1c40ef3766789dcd775
b5b5f41e12ccdd8f1d78b8afe5f2799df60bf5cb 8e2ac39a657c1e94781f88c105fe3092bfe303ba
b61fab3b1e5582aff8597e074ad9f565e98bb4f7 31bd39eeb360871772d992ae71e78017dfec6f09
b80135de577908e7bda060e846d49107ba3a0d73 d3e7b3a0415099f392b5f00ce21bcdef06c48fa9
ba29c226fba84a814156de3b450f53c2c6dc1810 aaaf15e85c5035e0e1e2fdc7ee20ff43c5a519ce
c0ebb27b94558c774b64996b8c383ee8d6b583b7 f9cc17db84b0d3c8a8b2c4e03fcf92d2dc19090c
c14c7318fc37debc1c0ed11ea7c047799de84371 419b533d8f12b0d256cf07086483395651eb8b6f
c18ec61db60725e2e9df78764561e1907a385d9c 6d93a076da9d64a3f42663d17750f3c1cc806cd0
c1e7d88d43818ebc0668194009825321bc38296d 9224e4e877965bc5fe79666202c1bcda6cf63e2a
c243568c19c89642c758e4c81fba40ebe0db0299 1ac02d197494291c7fc2fc86939ee03cba155793
c4cf3e7a20e7c76ac32304184caf55b19594403e 3363ba95a066f93596b37e64763d068b6cb3ccc3
c67e9198e1f902ee2b23a9751b3afd8ca1128fd6 ca1121382ae86b6513a0c32c87b77d76ada58ca1
c9c0e936e437a9935733b7e532f3c1bfce962d61 805d2c063973e7cf5739d74fe4efe4ddd2f1cb7f
ca46e9467ecd116124dd9772c8afdd7eaa92220b c326609b25bff05b6843be37d020be680c98b3c0
ca5c1e75eca296b3e64743eedd5f88c9152ea472 468da9d3c986fcf327f712dd7b3e1f9003b9d9e4
cb7f582ef46a7c95431c98e85567e45e78397c94 a6bc882087928791d48933d43eb7699d27493e9d
cbb951f9e26fd30f7b837e66f3c9db470ebc7047 fa2b34ef7a69ed386ad551d0076794ff467455f3
d0e38c76f2f3d31c350305ea4aea7a880e41c5f0 f41d4e99d56b3eb18dc377aa8647ae69ee4c6f25
d1986d0438d3f6a1eb5db71c8967c0d8c701c599 078bb2d283b78fb78871ec0e6b61658500776d52
d29f688feca1910fd7f7ea9a85c456a95bb7558b 224d1e577f1c3bcd914400e19465816756ca5bba
d522ea803fae09be15db1f85cb4faeb17ac1703b c483fd5ba10043920d602f65de982c21b5a927b4
d649feaa753f9c139669dfd3fa37bafdee0391db 9642ac1170e65309ea43368c3ccc75f3753fdd39
d6b4cfc1b90ba05116bfbf4d1330c99406e5a011 a8806d763b09bb85ef6c1ec5740666e3ed7aaee3
da0ec1881997ef377cba4b683690619077f7e628 15f1d61d077f0266c286af342179496ae97201d7
ddebaea4258025857b710d080e8aad5502233940 b92eeff7b40f1ca6c4160face373eef0d478d16f
e22d2d2cf9a557a6bdef4217c0ad39f5b03d9eb9 d7f17f8abd5a6a73d42a2260343aa84b2f77c070
e5499a061a9cf3f49d4a0bd89e3fe9c2e04703e9 80cbb618436bcd91d3f0c4e07dd70fe33c6ac0d7
e78404468e9c5e2d9973db1d753d9c9def5f15cf d970ce092a4d602f1033f737dce2bdfbe821e576
e7941e9c25a3720d07b62f56605829508e486dc8 cf6cb6c16d8bd0d9e924d2b4614d1b4ebef95ad4
e9cc007942b8708e6015f0459b97237ed3c7a35f 608cecfda4574c642326db2447d8cb5e64ad6f15
ea91b77eb3c18a62d5e2ff1f536a32ba56e7d61d 3b001bdd2a83973863f9b2d47c58f23446c8d95a
ef3fc0121b7552e4fb7689de82358c20a5655450 521098d81f3f655b627324a9bcf828ef57201fdc
f3b8f74932c32a73071529639e33e223d88bd7a1 89cdbf7f233a89fa7f26704d686452b9097e0f9b
f7a59846a96752c3039d187827ffd24e93f5ea10 da94067eb62438c509907a16c305c37d7fdc00c1
f8da0c04a341ede0aa53f91de3fdad090ef84d9b 2454e1e5993e080cfdd9314b91d1447804786521
f9f0821b3f581533b921315f3ff7ffdc0be833ed 27b536d6997528c4af7284eea3bcac48c7dc7f1f
```
