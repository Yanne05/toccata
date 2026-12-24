# Toccata

Courses de frappe en temps réel pour une classe, une équipe ou un groupe d'amis. L'animateur colle un texte, partage un code à six chiffres, et tout le monde tape en même temps. Aucun compte, aucune base de données.

## Démarrer

Prérequis : Node.js 22 ou plus récent.

```bash
npm install
```

```bash
npm run build
```

```bash
npm start
```

L'application est servie sur http://localhost:3000. Les appareils du même réseau Wi-Fi peuvent participer : quand l'animateur ouvre la page sur `localhost`, le salon affiche automatiquement l'adresse locale de son ordinateur dans le lien et le QR code. Le pare-feu doit autoriser les connexions entrantes sur le port.

Pour développer, avec rechargement automatique (interface sur le port 5173, serveur sur le port 3000) :

```bash
npm run dev
```

## Lien local permanent (macOS)

```bash
npm run service:install
```

Toccata démarre alors à chaque ouverture de session et se relance en cas d'arrêt, sur http://localhost:3000. Le service exécute une copie de l'application : relancez cette commande après toute modification du code. Elle interrompt les parties en cours. Journal : `~/Library/Logs/toccata.log`. Pour le retirer : `npm run service:uninstall`.

## Commandes

| Commande | Rôle |
|---|---|
| `npm run dev` | Interface et serveur en développement |
| `npm run build` | Version de production dans `dist/` |
| `npm start` | Lance la version de production |
| `npm run start:env` | Idem, avec les variables du fichier `.env` |
| `npm run typecheck` | Vérification TypeScript |
| `npm test` | Tests unitaires et d'intégration |
| `npm run test:e2e` | Tests dans de vrais navigateurs, sur la version de production (`npm run build` d'abord, et `npx playwright install chromium` la première fois) |
| `npm run test:load -- 50 1` | Test de charge : participants par salle, nombre de salles |

## Configuration

Toutes les variables sont facultatives et décrites dans [.env.example](.env.example) : port, capacité des salles, délais de reconnexion, durée de vie des salles, proxys de confiance. Une valeur invalide empêche le démarrage avec un message explicite.

## Organisation du code

```
src/
  shared/     Moteur de frappe, calculs, classement, cycle de vie, schémas, contrat des messages
  server/
    room.ts           État d'une salle, sans réseau ni minuterie
    player.ts         Rejeu et validation des frappes d'un participant
    room-manager.ts   Minuteries, diffusion, expiration
    handlers.ts       Messages Socket.IO : validation, autorisation, débit
  client/
    net/              Connexion, horloge synchronisée, sessions animateur et participant
    features/         Accueil, formulaire de partie, animateur, participant, frappe, résultats
    components/       Éléments d'interface partagés
tests/        unit, integration, e2e
```

Le moteur de frappe est le même des deux côtés. Le navigateur l'utilise pour afficher sans délai, le serveur pour calculer le score qui fait foi. Le détail des messages et du cycle de vie est dans [docs/architecture.md](docs/architecture.md).

## Règles de calcul

- **Vitesse nette** : (caractères corrects / 5) / minutes écoulées. Pour qui n'a pas terminé, le temps court jusqu'à la fin de la course.
- **Précision** : caractères justes / caractères saisis, en %. Retour arrière ne compte pas, une faute corrigée reste comptée.
- **Progression** : caractères correctement reproduits / caractères du texte, en %.
- **Terminé** : le contenu saisi correspond entièrement au texte.

Classement, dans l'ordre : texte terminé, temps le plus court, progression, précision, vitesse nette. En cas d'égalité parfaite : le moins de fautes, puis l'ordre d'arrivée dans la salle.

**Sans correction** (par défaut), la faute est comptée et le curseur attend le bon caractère. **Avec correction**, une faute s'inscrit dans le texte et s'efface avec Retour arrière. La saisie se bloque 12 caractères après la première faute restante : personne n'a à effacer un paragraphe entier et taper au hasard ne rapporte rien.

Les signes absents de nombreux claviers acceptent leur équivalent direct : `'` pour `’`, `"` pour `«` et `»`, `-` pour `–`, espace simple pour espace insécable. À la création, `…` devient `...` et les espaces en double sont réduits.

## Données et confidentialité

Tout vit dans la mémoire du serveur. **Un redémarrage ou un redéploiement efface les parties en cours et leurs résultats** ; les participants en sont avertis à l'écran. Exportez le CSV pour conserver un classement. Le navigateur ne garde que le thème, un brouillon de texte et l'identifiant temporaire de la partie.

## Limites de la protection contre la triche

Le serveur recalcule chaque score à partir des frappes horodatées, refuse les débits impossibles au clavier (plus de 40 caractères par seconde), les caractères groupés et les horaires antidatés, et signale ces participants à l'animateur. Le collage est bloqué.

Cela n'arrête pas tout. Un programme qui simule une frappe à vitesse humaine est indiscernable d'une personne, et le texte est présent dans le navigateur une demi-seconde avant le départ. Pour une épreuve à enjeu, une surveillance humaine reste nécessaire.

## Déploiement

Un `Dockerfile` est fourni. Voir [docs/deploiement.md](docs/deploiement.md).
