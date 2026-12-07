# Facebook Messenger

Envoyez des messages Messenger depuis Gladys, au nom de **votre page
Facebook**, avec la Send API officielle de Meta. Une scène envoie un texte
et/ou une image à une personne, et Gladys peut aussi vous envoyer ainsi ses
propres messages (les messages de vos scènes, ses réponses, ses messages
système, les images de caméra).

> **Développée sans le matériel : vos retours sont les bienvenus.** Cette
> intégration a été testée contre les vrais serveurs de Meta (jeton invalide,
> réponse enregistrée) mais sans vraie page Facebook : l'envoi réussi a été
> testé contre une Graph API simulée d'après la documentation de la Messenger
> Platform. Si quelque chose ne marche pas comme décrit, dites-le sur le
> [forum Gladys](https://community.gladysassistant.com) ou dans les
> [issues](https://github.com/guim31/gladys-facebook-messenger/issues).

## Ce qu'il faut

- Gladys Assistant 5.2.0 ou plus récent, avec un accès à Internet.
- Une **page Facebook** que vous gérez (une page, pas votre profil personnel :
  les robots Messenger parlent au nom d'une page).
- Une **appli Meta** avec le produit **Messenger** : sur
  [developers.facebook.com/apps](https://developers.facebook.com/apps/),
  **Créer une app**, type **Entreprise** (Business), puis ajoutez
  **Messenger**. Dans **Messenger → Paramètres de l'API Messenger → Générer des
  jetons d'accès**, connectez votre page et générez son **jeton d'accès de
  page** (il porte la permission `pages_messaging`).
- Tant que l'appli est en **mode développement**, Messenger ne livre les
  messages qu'aux personnes qui ont un rôle dans l'appli : ajoutez les membres
  du foyer comme **Testeurs** (**Rôles de l'app → Rôles**). Aucun examen de
  l'appli (App Review) n'est nécessaire pour cela.
- Chaque personne doit **écrire une fois à la page** (depuis Messenger,
  cherchez la page) : Messenger lui donne alors un **PSID**, le numéro qui
  l'identifie pour cette page.

## Installation

Installez l'intégration depuis **Intégrations → Installer depuis GitHub** avec
l'adresse `https://github.com/guim31/gladys-facebook-messenger`, puis remplissez
sa configuration :

| Champ                 | Quoi saisir                                                                                               |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| Jeton d'accès de page | Le jeton de la page généré ci-dessus (pas votre jeton d'utilisateur).                                     |
| ID de la page         | Facultatif. Vide : la page du jeton. Rempli : l'intégration vérifie que le jeton appartient à cette page. |
| Destinataires         | Des noms courts pour les PSID : `Alice = 1234567890123456; Bob = 6543210987654321`. 20 au plus.           |
| Plafond quotidien     | Le plus de messages envoyés sur 24 heures (100 par défaut) : protège la page d'une scène qui boucle.      |
| Langue                | Langue des erreurs transmises aux déclencheurs.                                                           |

Dès l'enregistrement de la configuration, l'intégration demande à Meta au nom
de qui parle le jeton : le statut de l'intégration passe au rouge avec la
raison si Meta le refuse, et le widget affiche le nom de la page s'il est
accepté.

### Trouver les PSID

Appuyez sur **Vérifier le jeton et lister les conversations** : l'intégration
vérifie le jeton, puis liste les dernières personnes qui ont écrit à la page
avec leur PSID (`Alice Martin = 1234567890123456`), et pour chaque
destinataire de la liste s'il a écrit ces dernières 24 heures. Personne ne
reçoit de message, rien n'est compté. Recopiez les PSID dans le champ
**Destinataires**.

## Ce que Gladys envoie

- **Vos messages Gladys** (les messages de vos scènes, les réponses de Gladys,
  ses messages système) : seulement si vous remplissez **Mon destinataire**
  dans votre profil Gladys, sous le bloc Messenger de « Mon compte » : un nom
  de la liste des destinataires, ou votre PSID. Le Markdown devient du texte
  simple ; un texte de plus de 2000 caractères (la limite de Messenger) est
  coupé avec « … ». Une image de caméra suit en photo, juste après le texte.
- **Les messages de l'action de scène.**

### La règle des 24 heures de Meta

Messenger n'est pas un canal de notification libre : une page ne peut écrire
à une personne **que dans les 24 heures qui suivent le dernier message de
cette personne à la page**. Hors de cette fenêtre, Meta refuse le message
(erreur 10, sous-code 2018278), et l'intégration le dit : « Alice n'a pas
écrit à la page depuis 24 h ». Écrire n'importe quoi à la page (un « salut »
suffit) ouvre une nouvelle fenêtre de 24 heures.

Hors de la fenêtre, Meta n'accepte que les messages portant un **tag de
message**, et seulement pour l'usage de ce tag : mise à jour d'un événement
confirmé, mise à jour de compte, suivi d'achat. L'action de scène propose ces
trois tags ; une alerte de la maison n'entre dans aucun, et un abus peut faire
restreindre la page par Meta. Les messages de Gladys ne portent jamais de tag.

## Tableau de bord

Le widget **Facebook Messenger** affiche si Meta accepte le jeton (le nom de la
page, ou le réglage qui manque), les messages envoyés sur les dernières
24 heures face au plafond quotidien, l'heure du dernier, le dernier échec (la
personne est nommée : « Hors 24 h: Alice »), et un bouton **Vérifier** qui
lance la vérification ci-dessus. La ligne d'échec et le bouton peuvent chacun
être masqués dans les réglages du widget.

## Scènes

### Déclencheurs

- **Message Messenger non envoyé** : un message d'une scène ou de Gladys n'a
  pas pu être envoyé. Filtres : la raison (configuration incomplète, jeton de
  page refusé, hors de la fenêtre de 24 heures, destinataire refusé, message
  refusé, plafond quotidien atteint, trop de messages pour Meta, Meta
  indisponible, pas de réponse de Meta) et qui l'a envoyé. Variables :
  `reason`, `origin`, `recipient`, `error`. Au plus une fois par raison toutes
  les 15 minutes, pour qu'une scène qui y répond ne boucle pas.
- **Plafond quotidien Messenger atteint** : les messages des dernières
  24 heures ont atteint le plafond de la configuration. Une fois, jusqu'à ce
  que le compte redescende. Variable : `limit`.

### Actions

**Envoyer un message Messenger** : le destinataire (un nom de la liste, ou un
PSID), le texte (2000 caractères au plus), une image (l'adresse publique d'une
image JPEG, PNG ou GIF : Meta la télécharge depuis ses propres serveurs, une
adresse de votre réseau local ne marche donc pas) et un tag de message
facultatif (voir la règle des 24 heures). Les variables de la scène sont
permises. Un échec s'affiche en rouge avec la raison ; seule cette action
échoue, la suite de la scène continue.

### Idées de scènes

- Quand on sonne, envoyer « Quelqu'un à la porte » avec l'image de la capture
  de caméra publiée sur votre serveur.
- Avec **Message Messenger non envoyé** et la raison « hors de la fenêtre de
  24 heures », envoyer la même alerte par un autre canal (SMS, push).
- Chaque matin, écrire « salut » à la page depuis Messenger : les alertes de
  la journée peuvent vous parvenir.

## Dépannage

- **« Meta refuse le jeton de page »** : le jeton a été révoqué (mot de passe
  changé, appli retirée de la page, rôle sur la page perdu). Générez-en un
  nouveau dans les paramètres Messenger de l'appli.
- **« Ce jeton est un jeton d'utilisateur »** : collez le jeton de la page,
  généré dans **Messenger → Paramètres de l'API Messenger**, pas celui de
  l'explorateur de la Graph API pour votre profil.
- **« Le jeton n'a pas la permission pages_messaging »** : générez le jeton
  depuis les paramètres Messenger de l'appli, qui l'accordent.
- **« … n'a pas écrit à la page depuis 24 h »** : voir la règle des 24 heures
  ci-dessus.
- **« L'appli Meta est en mode développement »** : ajoutez cette personne comme
  Testeur de l'appli (elle accepte l'invitation sur developers.facebook.com),
  ou publiez l'appli après l'examen de `pages_messaging`.
- **« Messenger ne connaît personne avec le PSID de … »** : un PSID appartient à
  une seule page ; recopiez-le depuis la vérification de cette page.
- **« … n'est pas joignable sur Messenger pour l'instant »** : la personne a
  bloqué la page ou fermé son compte.
- **« Pas de réponse de Meta »** : la requête est partie mais aucune réponse
  n'est revenue. Le message est peut-être arrivé : il n'est pas renvoyé.

## Limites

- Les messages passent par les serveurs de Meta : il faut Internet, et Meta les
  lit comme tout message Messenger. N'y mettez pas de secrets.
- Envoi seulement : la réception (un webhook de Meta vers Gladys) n'est pas
  proposée, Gladys ne peut donc pas répondre à ce que vous écrivez à la page.
- La règle des 24 heures de Meta (ci-dessus). Meta limite aussi les appels
  d'une page (environ 200 par jour pour chaque personne qu'elle peut joindre)
  et refuse les rafales : l'intégration dit alors « Meta refuse d'autres
  messages pour l'instant ».
- 2000 caractères de texte par message ; l'image de l'action de scène doit être
  une adresse publique.
- Aucun appareil dans Gladys : Gladys ne donne pas d'écran Appareils aux
  intégrations de communication. Les messages des dernières 24 heures, le
  dernier et le dernier échec sont dans le widget.
- L'ancien module Messenger de Gladys 3 (par Souil59, 2018) ne fonctionne
  plus ; cette intégration est nouvelle, écrite pour la Send API actuelle.
- Non affiliée à Meta. Facebook et Messenger sont des marques de Meta
  Platforms, Inc.
