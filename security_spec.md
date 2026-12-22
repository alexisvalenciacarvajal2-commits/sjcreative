# Especificación de Seguridad Firestore (Phase 0 - SJ Creative & El Taller del Artesano)

## 1. Invariantes de Datos
1. **Master Gate / Identidad Verificada**: Ningún documento puede leerse ni escribirse sin autenticación verificada (`request.auth != null && request.auth.token.email_verified == true`).
2. **Separación de Negocios**: Toda orden (`orders`), material (`materials`) y movimiento (`transactions`) valida estrictamente su campo de unidad (`sj_creative` | `el_artesano` | `nomina_consolidada`).
3. **Anti-Escalamiento de Privilegios**: Solo el administrador maestro (`sjcreativev@gmail.com` o UID en `/admins/{uid}`) puede crear o modificar `/roles/{roleId}`, `/staff/{staffId}` o asignar roles administrativos.
4. **Inmutabilidad y Límites**: `id` de documento debe cumplir `^[a-zA-Z0-9_-]+$` (`<= 128` chars), `ownerUid` es inmutable tras la creación y todos los strings/arrays tienen límites explícitos de tamaño.
5. **Query Enforcer sin lecturas O(n)**: Todas las reglas `allow list` evalúan exclusivamente `resource.data` (`ownerUid`, `memberUids`) o el email verificado del administrador maestro, sin `get()` ni `exists()`.

## 2. Payloads Adversarios ("Dirty Dozen")
1. Usuario sin autenticar intentando `list` sobre `/orders`. -> `PERMISSION_DENIED`.
2. Usuario autenticado con `email_verified: false` intentando crear en `/orders`. -> `PERMISSION_DENIED`.
3. Documento en `/orders` con campo fantasma `isFree: true` (Shadow Update). -> `PERMISSION_DENIED`.
4. Documento en `/orders` con `ownerUid` suplantado de otro usuario. -> `PERMISSION_DENIED`.
5. ID de documento en `/clients/{id}` de 200 caracteres o con caracteres inválidos (`../../hack`). -> `PERMISSION_DENIED`.
6. Actualización de `/orders/{id}` intentando cambiar `ownerUid` tras la creación. -> `PERMISSION_DENIED`.
7. Operario no-admin intentando crear o editar `/roles/{roleId}`. -> `PERMISSION_DENIED`.
8. Operario no-admin intentando modificar salario en `/staff/{staffId}`. -> `PERMISSION_DENIED`.
9. Documento en `/orders` con `negocioResponsable: "otra_empresa"` fuera del enum permitido. -> `PERMISSION_DENIED`.
10. Array `memberUids` en cualquier colección superando 10 elementos. -> `PERMISSION_DENIED`.
11. Transacción financiera con `amount` no numérico o tipo inválido. -> `PERMISSION_DENIED`.
12. Escritura directa en `/test/connection` o cualquier ruta fuera del blueprint. -> `PERMISSION_DENIED`.
