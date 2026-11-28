# Deployments — `batch_registry`

Este archivo registra únicamente metadatos públicos de deploy. No contiene claves
secretas, seed phrases ni material de firma.

## Testnet — 2026-11-28

| Campo | Valor |
| --- | --- |
| Red | Stellar Testnet (`Test SDF Network ; September 2015`) |
| Contrato | `CDPIMSMR2K2PH4NHEPWWRE5ARAC3G2T2T5KUDATFPV6NSX7GHISSH4IM` |
| WASM SHA-256 | `121f9d2ceba63e1eeafb50b945e51f6720d0cc26bd925ba13e4d5c385b4785f3` |
| WASM size | 21,945 bytes optimizado |
| Admin/deployer público | `GB3LBUTHQAGXXSG72I3GB35RWFGHRWTZIMHP24EF2Q4FCUQ3QFOJYVTB` |
| Alias local de deployer | `vinotrack-testnet-deployer` (secret solo en Windows Secure Store) |
| Commit de integración | `4acb3f0fc7c6d5e04288a0b17b5849272c02a1cf` |
| Commit del contrato auditado | `578460bc0f68dc56afa03214bc9d16e89a88f33f` |
| Toolchain | `rustc 1.98.1`, `soroban-sdk 22.0.11`, `stellar-cli 30.0.1` |
| Protocolo del WASM | v22, deployado en testnet protocolo 30 |

### Transacciones de deploy

| Operación | Transaction hash |
| --- | --- |
| Upload WASM | `b449f85ad5f5983bed902089f3cf5a7d31fb3701f4552c0582c2f7985c3bd5df` |
| Deploy + constructor | `f44b9dd52d00cfecfba4b9d07039c33b93feffd5af1036a156adbbb4452dbe74` |

Explorer del contrato:
`https://lab.stellar.org/r/testnet/contract/CDPIMSMR2K2PH4NHEPWWRE5ARAC3G2T2T5KUDATFPV6NSX7GHISSH4IM`

### Smoke test on-chain ejecutado

Actores públicos usados:

| Actor | Address | Rol |
| --- | --- | --- |
| Winery/admin smoke | `GB3LBUTHQAGXXSG72I3GB35RWFGHRWTZIMHP24EF2Q4FCUQ3QFOJYVTB` | `Winery = 1` |
| Lab smoke | `GDMWFIXMBAKUTTMDT5AK5CRPEYKXULD22FLJ6LTFIAFZM5SLCDTMMKUN` | `Lab = 4` |

Datos públicos del smoke test:

| Campo | Valor |
| --- | --- |
| `batch_id` | `601bbab7579d33e1c315fa516434a75e5b65553ce5c8f7f37337cac8d8c3a35b` |
| `data_hash` | `1e3a3cf78b33830e551fe38dbec755e0a18ee031121df3bf565eb3ae7978def4` |
| Código de botella público de prueba | `SMOKE-BOTTLE-0001` |
| `merkle_root` / `code_hash` de una sola hoja | `1b45db71d6ba7584c1a0defb7af3e3213449fdda680697aa040db20b4052c0f3` |
| `event_hash` | `f17ab52b71a99bb1855db33b5c01cc51b5376576b33fee41657cc44b19fca952` |
| `doc_hash` | `4892b571681d250c370e7eb76e27c2af11bae765c2a60697f9d5f513ccc52185` |

Transacciones y resultados:

| Paso | Transaction hash / resultado |
| --- | --- |
| `register_actor` winery | `d0e0ce9acff6b2644cb448b9842ceb76d17fcf58a0e072ac27038a7252a22632` |
| `register_actor` lab | `049dfdc52897485c917f8e40dffa1f6de6934acf8092853cc90ca7df079bbac2` |
| `register_batch` | `ef62f7d827a10570e0efd890bc52cd166624ce0f7d4407c713c746057867c7dc` |
| `add_event` (`Analysis`, con `doc_hash`) | `b5003945fbe266b21b2604b6b0de42637354b26a82f6c66a19fd5b89efb9b2e1`; nivel inicial 2 |
| `attest` por lab | `e06b4abb75baf705cd0bdf5b3cd0b1d8159e47c09252b4140af3072c0f132579`; nivel resultante 4 |
| `set_unit_state` sin registro → `Scanned` | `dd32410122a5db49f99c524842eaac3050aa9ec0a4852d125f79e022edc5f99c` |
| `set_unit_state` `Scanned` → `Opened` | `72672636c3923c115cc0d72a23ccf6c0dd1c791215e52f667987a9259639cb07` |

Lecturas verificadas:

- `get_admin()` devolvió `GB3LBUTHQAGXXSG72I3GB35RWFGHRWTZIMHP24EF2Q4FCUQ3QFOJYVTB`.
- `get_batch(batch_id)` devolvió `state = 1` (`Anchored`) y los hashes esperados.
- `get_event(batch_id,event_hash)` devolvió `kind = 4`, `level = 4`, `revoked = false` y el lab en `attestors`.
- `get_attestation(batch_id,event_hash,lab)` devolvió `role = 4`, `level = 4`, `revoked = false`.
- `get_event_count(batch_id)` devolvió `1` y `get_events(batch_id,0,25)` devolvió el evento.
- `get_unit(code_hash)` devolvió `state = 3` (`Opened`).
- Simulación `Opened -> Scanned` falló correctamente con `Error(Contract, #17)` (`InvalidStateTransition`).

### Notas operativas

- Las claves secretas están fuera del repositorio, en Windows Secure Store, bajo
  los alias locales `vinotrack-testnet-deployer` y `vinotrack-testnet-lab`.
- El CLI parsea los enums unitarios exportados por este contrato como sus
  discriminantes numéricos (`Winery=1`, `Lab=4`, `Analysis=4`, `Scanned=2`,
  `Opened=3`). Un `Option<BytesN<32>>` con valor se pasa como string JSON hex;
  omitir el argumento representa `None`.
- La cuenta deployer y la cuenta lab son exclusivamente de testnet. No deben
  reutilizarse para mainnet.

## Testnet — instancia piloto de escritura automática (2026-11-28)

| Campo | Valor |
| --- | --- |
| Red | Stellar Testnet (`Test SDF Network ; September 2015`) |
| Contrato | `CAW7MWDZBSQG2FPVDWVENMLNYBI4RZHUPATOSCJ7OEFSENCTYC3YV6VT` |
| WASM SHA-256 | `121f9d2ceba63e1eeafb50b945e51f6720d0cc26bd925ba13e4d5c385b4785f3` (mismo WASM auditado) |
| WASM size | 21,945 bytes optimizado |
| Admin piloto público | `GDDQMHU63YJNDBADHBIRP64EAY4RP6MSQ5LG4YNFE2FBTOMNQ3LKMWNU` |
| Commit del contrato auditado | `578460bc0f68dc56afa03214bc9d16e89a88f33f` |
| Uso | Instancia activa del pipeline de escritura automática del backend (`STELLAR_G1_CONTRACT_ID`) |

Explorer del contrato:
`https://lab.stellar.org/r/testnet/contract/CAW7MWDZBSQG2FPVDWVENMLNYBI4RZHUPATOSCJ7OEFSENCTYC3YV6VT`

### Notas operativas (piloto)

- Esta instancia utiliza el mismo WASM auditado que el contrato original del
  smoke test (`CDPIMSMR2K2PH4NHEPWWRE5ARAC3G2T2T5KUDATFPV6NSX7GHISSH4IM`). Ese
  contrato original permanece como referencia del smoke test documentado arriba,
  pero el secret de su admin (`GB3LBUTH…`, guardado en Windows Secure Store) no
  está disponible en la máquina/entorno de despliegue del servidor.
- La clave secreta del admin piloto (`PILOT_ADMIN_SECRET`, correspondiente a
  `GDDQMHU63YJNDBADHBIRP64EAY4RP6MSQ5LG4YNFE2FBTOMNQ3LKMWNU`) vive únicamente en
  variables de entorno del servidor de despliegue y **nunca** se guarda en el
  repositorio.
- La cuenta admin piloto y esta instancia son exclusivamente de testnet. No
  deben reutilizarse para mainnet.
