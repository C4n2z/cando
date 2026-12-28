# Rulesets

Diese Datei beschreibt die Regeln, mit denen GitHub den Branch main schützt.
GitHub liest sie **nicht automatisch**. Eine Änderung wirkt erst, wenn Can sie
von Hand an GitHub schickt.

- Erstmals anlegen:

      gh api --method POST repos/C4n2z/cando/rulesets --input .github/rulesets/main-schutz.json

- Ändern (die ID zeigt `gh api repos/C4n2z/cando/rulesets`):

      gh api --method PUT repos/C4n2z/cando/rulesets/<ID> --input .github/rulesets/main-schutz.json

Nicht per Pipeline: Dafür bräuchte sie Admin-Rechte, und ein Pull Request
könnte die Regeln ändern, die ihn selbst prüfen sollen.
