# Architecture

## Cycle de vie d'une salle

```
waiting ──► countdown ──► running ──► finished ──► waiting (manche suivante)
              │
              └──► waiting (tous les participants sont partis)

Tout état peut passer à closed : fermeture, expiration, absence de l'animateur, arrêt du serveur.
```

Toute autre transition lève une erreur (`src/shared/lifecycle.ts`).

- **countdown** : le serveur fixe `startAt`, trois secondes plus tard. Chaque client estime l'heure du serveur (cinq allers-retours, le plus court fait foi) et affiche le décompte à partir de `startAt`.
- **running** : le texte est envoyé 600 ms avant le départ, pour arriver à temps sur les réseaux lents. La course s'arrête quand tout le monde est arrivé, à la limite de temps, sur ordre de l'animateur, ou après 60 minutes.
- **finished** : résultats figés. Une nouvelle manche garde les participants et incrémente `round`, ce qui rend inoffensif tout message en retard.

## Messages

Le contrat typé est dans `src/shared/protocol.ts`. Chaque demande reçoit une réponse `{ ok: true, ... }` ou `{ ok: false, error, message }`.

| Émetteur | Message | Rôle |
|---|---|---|
| Tous | `time:sync`, `room:check` | Horloge, vérification d'un code |
| Animateur | `host:create`, `host:resume` | Création, reprise avec jeton |
| Animateur | `host:update`, `host:kick`, `host:start`, `host:end`, `host:replay`, `host:close` | Pilotage |
| Participant | `player:join`, `player:resume`, `player:leave` | Présence |
| Participant | `player:input` | Lot de frappes |
| Serveur | `host:state`, `room:state` | État de la salle (le texte n'est transmis qu'à l'animateur) |
| Serveur | `game:text`, `game:board`, `game:rank`, `player:result` | Course et résultats |
| Serveur | `room:closed`, `session:kicked`, `session:replaced` | Fin de session |

## Frappes et reconnexion

Le client envoie au plus quatre lots par seconde : `{ round, from, ops }`, où `from` est le numéro de la première opération et chaque opération vaut `[instant, caractère]` ou `[instant, nombre de caractères effacés]`. Le serveur rejoue les opérations nouvelles, ignore les doublons et confirme le total reçu.

Pendant une coupure, la saisie continue sur l'appareil. Au retour, le serveur annonce la dernière opération connue et le client renvoie la suite avec ses horaires d'origine. Après une actualisation de la page, l'état complet est restauré depuis le serveur ; seules les frappes des 250 dernières millisecondes peuvent manquer.

Une opération ne peut ni se situer dans le futur, ni précéder de plus de 1,5 seconde le dernier message reçu.

## Diffusion

- Classement : une fois toutes les 700 ms, à l'animateur et aux participants déjà arrivés. Les autres ne reçoivent que leur rang, et seulement s'il change.
- Arrivées dans la salle : regroupées par tranches de 80 ms.

## Rendu de la frappe

Le texte est monté une fois par React. Chaque frappe modifie ensuite directement les attributs des seuls caractères concernés, ce qui garde un coût constant quelle que soit la longueur du texte. Aucun état ne change la graisse ou la chasse des caractères.

La saisie passe par un `<textarea>` natif invisible : dispositions AZERTY et QWERTY, touches mortes, méthodes de saisie et claviers mobiles sont pris en charge par le système (`keyboard-input.ts`).

## Mise à l'échelle

Les salles étant en mémoire, l'application fonctionne avec **un seul processus**. Plusieurs instances derrière un répartiteur ne partageraient pas les parties.
