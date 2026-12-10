# 🤖 TradeBots — une équipe de bots de trading pour MetaTrader 5

Cinq bots qui travaillent ensemble, chacun avec un rôle précis :

| Bot | Rôle |
|---|---|
| **Scanner** | Parcourt tous les marchés (or, argent, pétrole, gaz, S&P500, EUR/USD, BTC…) et classe ceux qui ont la tendance la plus nette |
| **Analyste** | Sur les meilleurs marchés, cherche une entrée précise : repli sur l'EMA20 dans une tendance propre, puis reprise |
| **Risk manager** | A un droit de veto : calcule la taille du lot (0,5 % du capital risqué), bloque si spread trop large, trop de positions, perte max du jour atteinte |
| **Exécuteur** | Envoie les ordres validés à MT5 avec stop loss et take profit |
| **Coordinateur** | Chef d'équipe : fait tourner les bots dans l'ordre, applique tes commandes du tableau de bord |

Le **tableau de bord web** (http://localhost:8000) affiche le compte, la courbe d'équité, les positions, le classement du Scanner, les signaux et le journal de chaque bot, avec trois boutons : **Pause**, **Reprendre**, **Tout fermer**.

---

## ⚡ Installation automatique (ordinateur qui reste allumé)

Les bots tournent sur un ordinateur **Windows allumé 24h/24** : ton PC, ou mieux un **VPS Windows** (souvent offert par le broker). Ton argent reste **chez ton broker** : le site ne fait que regarder et commander les bots.

```
Broker (ton argent)  ←→  MetaTrader 5  ←→  bots (main.py)  ←→  Tailscale (https)  ←→  tradebots.corpushovdjo.com
                         └──────── sur l'ordinateur allumé ────────┘
```

1. Installe **MetaTrader 5** (celui de ton broker), connecte-toi à ton compte (démo pour commencer) et active **Algo Trading**.
2. Copie le dossier `tradebots` sur l'ordinateur et double-clique sur **`windows\INSTALLER.bat`**. Il :
   - installe Python et les bibliothèques ;
   - te demande ton compte MT5 (démo ou réel) et le mot de passe de l'application, et les écrit dans `config.yaml` ;
   - désactive la mise en veille et fait démarrer les bots **tout seuls à chaque ouverture de session**, avec relance automatique s'ils s'arrêtent (journal : `tradebots.log`) ;
   - relie l'ordinateur à ton site avec **Tailscale** (gratuit, à créer une fois) et t'affiche **un lien à ouvrir sur ton téléphone** (aussi enregistré dans `ADRESSE-DES-BOTS.txt`).
3. Ouvre ce lien sur ton téléphone, entre le mot de passe : tu vois tes vrais bots en direct.

On peut relancer `INSTALLER.bat` à tout moment pour changer les réglages. Pour qu'ils repartent aussi après une coupure de courant, active l'ouverture de session automatique (`netplwiz`).

---

## 1. Installation (PC Windows)

La bibliothèque MetaTrader 5 pour Python ne marche que sous **Windows** (ou un VPS Windows).

1. Installe **Python 3.11+** depuis python.org (coche « Add Python to PATH »).
2. Installe **MetaTrader 5** (celui de ton broker), connecte-toi à ton compte.
3. Dans MT5 : *Outils → Options → Expert Advisors* → coche **« Autoriser le trading algorithmique »**, et active le bouton **Algo Trading** dans la barre d'outils.
4. Dézippe ce dossier, ouvre un terminal dedans et tape :
   ```
   pip install -r requirements.txt
   ```

## 2. Tester sans rien risquer (simulation)

```
python main.py --mode paper
```
Ouvre http://localhost:8000. Le marché est simulé (prix aléatoires) : ça sert à voir l'équipe tourner et les boutons fonctionner, **pas** à juger si la stratégie gagne.

## 3. Compte démo MT5 (étape fortement conseillée)

Ouvre un compte démo chez ton broker (gratuit, 2 minutes), puis dans `config.yaml` :
```yaml
mode: mt5_demo
mt5:
  login: 12345678
  password: "ton_mot_de_passe"
  server: "NomDuBroker-Demo"
```
**Vérifie les noms des symboles** dans MT5 (*Affichage → Symboles*) : selon le broker, l'or s'appelle `XAUUSD`, `GOLD` ou `XAUUSD.m`, le pétrole `USOIL`, `WTI` ou `XTIUSD`… Mets les bons noms dans la liste `symbols`. Le Scanner te signale dans le journal ceux qu'il ne trouve pas.

Puis : `python main.py`

Laisse tourner **au moins 3 à 4 semaines** et regarde la courbe d'équité.

## 4. Compte réel

Quand les résultats en démo te conviennent :
```yaml
mode: mt5_live
confirm_live: true
```
Sans `confirm_live: true`, le mode réel refuse de démarrer. Et en mode `mt5_demo`, si le compte connecté est un compte réel, les bots s'arrêtent par sécurité.

Pour que les bots tournent 24h/24, installe-les sur un **VPS Windows** (beaucoup de brokers en offrent un).

---

## 📱 Mettre l'application sur ton téléphone

L'application est servie par tes bots eux-mêmes : tant que `main.py` tourne, ton téléphone peut l'ouvrir.

1. **Change le mot de passe** dans `config.yaml` → `dashboard: password: "..."`.
2. Trouve l'adresse du PC/VPS :
   - **À la maison (même Wi-Fi)** : sur le PC, tape `ipconfig` → « Adresse IPv4 » (ex : `192.168.1.25`). Sur le téléphone : `http://192.168.1.25:8000`
   - **De partout (VPS)** : `http://IP-DU-VPS:8000`. Ouvre le port 8000 dans le pare-feu Windows du VPS.
   - Au premier lancement, Windows demande d'autoriser Python sur le réseau : clique **Autoriser**.
3. Entre ton mot de passe.
4. Installe-la :
   - **iPhone (Safari)** : bouton Partager ⬆️ → **« Sur l'écran d'accueil »**
   - **Android (Chrome)** : menu ⋮ → **« Ajouter à l'écran d'accueil »** (ou « Installer l'application »)

L'icône TradeBots apparaît sur ton écran d'accueil et s'ouvre en plein écran, comme une vraie app.

Cinq onglets :

| Onglet | Ce qu'on y voit |
|---|---|
| 🏠 **Accueil** | équité, courbe (touche-la pour lire une valeur), résultat du jour, % de trades gagnants, l'équipe en direct avec ses 3 derniers messages, boutons Pause / Reprendre / Tout fermer, positions avec une jauge « où en est le prix entre le stop et l'objectif » |
| 💬 **Équipe** | **les bots discutent entre eux** : schéma animé « qui parle à qui », discussion façon messagerie (le Scanner prévient l'Analyste, l'Analyste demande au Risk « tu valides ? », le Risk valide 👍 ou met son veto ✋, l'Exécuteur annonce l'ordre, le Coordinateur fête les gains 🎉 ou rassure après une perte 🛡️), avec les **réactions** de chaque bot. Tu peux réagir toi aussi et **écrire au Coordinateur** (« bilan », « positions », « marchés », « pause », « reprends »). Fiche de chaque bot en touchant son avatar. Le journal brut reste disponible. |
| 📈 **Marchés** | classement du Scanner et derniers signaux |
| 📊 **Stats** | trades clôturés, % gagnants, P&L total, profit factor, meilleur/pire trade, parcours des signaux (proposés → validés → exécutés, vetos), P&L par marché, qui parle le plus, historique des trades |
| 🎓 **Apprendre** | comment l'équipe décide (avec tes réglages réels), petit quiz, lexique (EMA, RSI, ATR, SL, TP, lot, spread…), installation sur l'écran d'accueil, réglages (adresse des bots, alertes) |

**Alertes** : dans Apprendre › Réglages, active les notifications pour être prévenu des gains, pertes et alertes quand l'app est en arrière-plan (sur iPhone, il faut d'abord l'installer sur l'écran d'accueil).

> 🔒 Pour plus de sécurité depuis Internet, tu peux passer par **Tailscale** (gratuit) : installe-le sur le VPS et sur le téléphone, et utilise l'adresse Tailscale à la place de l'IP publique, sans ouvrir de port.

**En ligne** : l'application est aussi publiée sur Hostinger, à l'adresse https://tradebots.corpushovdjo.com (dossier `public_html/tradebots` de corpushovdjo.com). Elle s'y ouvre en démo ; pour y voir tes vrais bots, indique leur adresse https dans Apprendre › Réglages.

**Aperçu sans les bots** : ajoute `#demo` à la fin de l'adresse pour voir l'app avec des données simulées (discussion et réactions comprises). Le dossier `dashboard/` peut aussi être mis tel quel sur n'importe quel hébergement (GitHub Pages, Hostinger…) : il s'ouvre en démo, et dans Apprendre › Réglages tu peux indiquer l'adresse **https** de tes bots (Tailscale Funnel, tunnel Cloudflare).

---

## Réglages utiles (`config.yaml`)

- `risk_per_trade_pct: 0.5` → % du capital perdu si le stop loss est touché
- `max_daily_loss_pct: 3.0` → au-delà, pause automatique jusqu'au lendemain
- `max_open_positions: 3`
- `sl_atr` / `tp_atr` → distance du stop et de l'objectif (ratio 1:2 par défaut)
- `timeframe: M15` et `cycle_seconds: 60`

## Sécurité intégrée

- Chaque ordre part **avec un stop loss** côté broker : si le PC s'éteint, les positions restent protégées.
- Les bots ne touchent qu'à **leurs propres positions** (numéro `magic`), jamais à tes trades manuels.
- Le Risk manager peut refuser n'importe quel signal ; le bouton ⛔ ferme tout instantanément.
- Ne partage jamais `config.yaml` : il contient ton mot de passe.

## Ajouter un bot

Chaque bot est un petit fichier dans `bots/`. Pour en ajouter un (ex : filtre d'actualités économiques, alertes Telegram), crée une classe avec une méthode `run()` et appelle-la dans `bots/coordinator.py` → `run_cycle()`.

## Structure

```
main.py              lanceur
config.yaml          tous les réglages
bots/                scanner, analyst, risk, executor, coordinator
brokers/             mt5_broker (réel/démo), paper_broker (simulation)
dashboard/           application web installable (index.html, manifest.json, sw.js, icônes) + serveur (app.py)
indicators.py        EMA, RSI, ATR
storage.py           mémoire partagée (SQLite) : journal, signaux, discussion, réactions, trades clôturés
```

> ⚠️ Le trading à effet de levier (CFD, forex, matières premières) peut faire perdre plus vite qu'on ne le pense. Aucune stratégie n'est garantie : ce logiciel est un outil, pas un conseil financier.
