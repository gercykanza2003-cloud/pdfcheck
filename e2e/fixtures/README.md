# Fixtures E2E

Fichiers PDF de test, générés et sans donnée personnelle.

| Fichier              | Contenu                                                                           |
| -------------------- | --------------------------------------------------------------------------------- |
| `protege-aes256.pdf` | Une page, chiffrée en AES-256, mot de passe utilisateur `pdfcheck`                |
| `restreint-rc4.pdf`  | Une page, chiffrée en RC4 128 bits sans mot de passe d’ouverture, copie interdite |

Les autres documents de test sont construits à la volée avec pdf-lib (`src/test/pdf-fixtures.ts`).

Les fichiers chiffrés ont été produits avec [pypdf](https://pypdf.readthedocs.io/) à partir d’un PDF
d’une page généré par pdf-lib :

```python
from pypdf import PdfWriter
from pypdf.constants import UserAccessPermissions as P

w = PdfWriter(clone_from="note.pdf")
w.encrypt(user_password="pdfcheck", owner_password="owner-secret", algorithm="AES-256")
w.write("protege-aes256.pdf")

w = PdfWriter(clone_from="note.pdf")
w.encrypt(user_password="", owner_password="owner-secret", algorithm="RC4-128", permissions_flag=P.PRINT)
w.write("restreint-rc4.pdf")
```
