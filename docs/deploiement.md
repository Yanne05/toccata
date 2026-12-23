# Déploiement

## Ce qu'exige l'application

- Un hébergement qui garde un processus Node.js **actif en permanence** et accepte les WebSockets persistants : Render, Railway, Fly.io, un VPS, ou tout service de conteneurs.
- **Une seule instance**, sans mise à l'échelle automatique ni mise en veille : les parties vivent en mémoire.
- HTTPS devant l'application pour un usage public. Sans HTTPS, la copie en un clic et le maintien de l'écran allumé utilisent des solutions de repli ou sont inactifs ; le jeu fonctionne.

Les plateformes de fonctions éphémères ne conviennent pas, car elles ne garantissent pas une mémoire partagée entre les connexions.

Essai du 23 décembre 2026 sur Vercel : l'application s'y affiche, mais 60 requêtes simultanées ont atteint 5 instances différentes, et les participants ne trouvaient pas la partie de l'animateur. L'offre Hobby coupe aussi chaque connexion au bout de 5 minutes. L'y faire fonctionner demanderait de partager l'état des parties dans un service externe tel que Redis.

## Docker

```bash
docker build -t toccata .
```

```bash
docker run --rm -p 3000:3000 toccata
```

Dans un conteneur, l'adresse locale de l'ordinateur ne peut pas être détectée : ouvrez l'application avec l'adresse que les participants utiliseront, par exemple `http://192.168.1.20:3000`, pour que le lien et le QR code soient justes.

## Render, Railway, Fly.io

1. Créez un service web à partir du dépôt ; le `Dockerfile` est détecté.
2. Fixez le nombre d'instances à 1 et désactivez la mise en veille.
3. Définissez `TRUST_PROXY=1`, sinon toutes les limites par adresse IP s'appliquent au proxy de la plateforme. Sur Render, l'adresse fournie par Cloudflare est utilisée automatiquement.
4. Contrôle de santé : `GET /healthz`.

Le port est lu dans `PORT`, que ces plateformes renseignent. Sans Docker : construction `npm ci && npm run build`, démarrage `npm start`. Vérifiez les offres et la prise en charge des WebSockets dans la documentation à jour de la plateforme.

### Version en ligne

L'application est publiée sur https://toccata.onrender.com (offre gratuite de Render, Francfort, une instance). Après un envoi de code sur la branche `main`, ouvrez le service dans Render et choisissez « Manual Deploy » : le déploiement n'est pas automatique et interrompt les parties en cours. L'offre gratuite met le service en veille après 15 minutes sans trafic. Pour l'éviter, le serveur visite sa propre adresse toutes les 10 minutes (`KEEP_AWAKE=0` pour l'arrêter). Une tâche GitHub (`.github/workflows/keep-awake.yml`) sert de filet de sécurité ; GitHub la suspend après 60 jours sans activité sur le dépôt, et elle se réactive dans l'onglet Actions. Render accorde 750 heures gratuites par mois et par espace de travail, soit un seul service allumé en permanence (744 heures pour 31 jours) : n'y ajoutez pas un second service gratuit, sinon tous seraient suspendus jusqu'au mois suivant. Render peut aussi redémarrer un service gratuit à tout moment.

## VPS avec Nginx

```nginx
map $http_upgrade $connection_upgrade {
  default upgrade;
  ''      close;
}

server {
  listen 443 ssl;
  server_name jeu.exemple.org;
  # ssl_certificate ... ; ssl_certificate_key ... ;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 75s;
  }
}
```

L'en-tête `Host` doit être transmis : le serveur le compare à l'origine de la page pour refuser les connexions venues d'autres sites. Lancez l'application avec `TRUST_PROXY=1` et un gestionnaire de processus (systemd, par exemple), en une seule instance.

## Mises à jour

Un redéploiement interrompt les parties en cours. À l'arrêt (`SIGTERM`), le serveur prévient les navigateurs, qui affichent que la partie et ses résultats sont perdus. Déployez en dehors des séances.
