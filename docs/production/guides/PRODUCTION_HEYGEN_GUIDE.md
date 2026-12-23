# GUIDE PRATIQUE HEYGEN — PRODUCTION DE LA VIDÉO ATELIER & PRODUCTION (ÉLANCÉ)

> **Objectif :** Permettre de produire la vidéo promotionnelle de 2 min 45 s dans **HeyGen** rapidement, avec un rendu naturel en arabe tunisien / français et une intégration propre des captures d'écran réelles d'Élancé.

---

## 1. CHOIX ET CONFIGURATION DE L'AVATAR

### Profil recommandé
- **Genre & Apparence :** Homme, 32–42 ans, présentation soignée et chaleureuse, style dirigeant / présentateur commercial moderne.
- **Tenue :** Costume moderne (bleu marine ou anthracite) sur chemise blanche ou bleu clair sans cravate (smart business — moderne et accessible aux patrons d'ateliers et PME industrielles).
- **Arrière-plan :** Studio neutre moderne (ou fond transparent / green screen dans HeyGen pour placer derrière lui un fond bleu nuit `#030A1C` aux couleurs d'Élancé / ACYA).
- **Positionnement selon les scènes :**
  - **Scènes 1 et 7 (Intro & Conclusion) :** Avatar en **plein écran** (cadrage buste/épaules, centré ou légèrement décalé à droite pour laisser place aux titres à gauche).
  - **Scènes 2 à 6 (Démonstrations interface) :** Avatar en **incrustation circulaire ou rectangle arrondi (Picture-in-Picture)** dans le coin **bas-droite** (`22 % – 25 %` de la hauteur de l'écran), avec bordure subtile `#2563EB` (2 px) et ombre portée douce.
  - *Astuce importante :* Garder le coin bas-gauche libre pour les bandeaux texte (Lower Thirds) et la zone centrale libre pour les tableaux et modales d'Élancé.

---

## 2. CONFIGURATION DE LA VOIX (ARABE TUNISIEN + FRANÇAIS)

La réussite de cette vidéo dépend avant tout du naturel du mélange **arabe tunisien + termes français** (*code-switching*). Deux options dans HeyGen :

### Option A (Recommandée — Rendu le plus naturel et authentique) : Voix clonée ou enregistrement voix humaine + Lip-Sync HeyGen
1. Enregistrer le script de `PRODUCTION_PROMOTIONAL_SCRIPT_TN.md` avec un locuteur tunisien natif (micro cravate ou micro USB dans une pièce calme), en découpant en **7 fichiers audio WAV/MP3** (un par scène).
2. Importer chaque piste audio dans la scène correspondante sur HeyGen (**Audio Script → Upload Audio**).
3. HeyGen synchronisera automatiquement les lèvres, les micro-expressions et les gestes de l'avatar sur la voix tunisienne authentique.
- **Avantage décisif :** Prononciation 100 % tunisienne authentique, zéro accent artificiel sur les mots français (*Ordre de Fabrication, Coût de Revient, Dépôt, Stock, Validé*).

### Option B (100 % TTS dans HeyGen — ElevenLabs / Multilingual v2)
Si vous utilisez la synthèse vocale intégrée à HeyGen :
1. Choisir une voix masculine **Multilingual v2** (idéalement arabe maghrébin / tunisien ou voix arabe naturelle masculine compatible multilingue).
2. Régler les paramètres :
   - **Speed :** `1.00` à `1.05` (rythme commercial fluide, jamais lent).
   - **Pitch / Emotion :** Ton enthousiaste et posé (*Confident / Friendly*).
3. **Astuces de ponctuation pour HeyGen TTS :**
   - Ajouter des virgules ou points de suspension (`...`) avant chaque terme français pour éviter les collages phonétiques.
   - Vérifier à l'écoute la prononciation des acronymes et termes clés :
     - `Élancé` → si mal prononcé, écrire `É-lan-cé` ou `إيلونسي` selon le moteur vocal.
     - `TND` → prononcer « dinar » ou écrire « دينار » dans le script TTS si le moteur lit « T-N-D » lettre par lettre.
     - `Validé` / `Annulé` / `Pointage` → écouter chaque phrase en prévisualisation avant génération finale.

---

## 3. WORKFLOW PAS-À-PAS DANS HEYGEN

### Étape 1 : Enregistrer les 5 captures vidéo d'écran d'Élancé
Enregistrer 5 clips MP4 en `1920 × 1080` (sans son) correspondant exactement au storyboard (`PRODUCTION_VIDEO_STORYBOARD.md`) :
1. `clip_02_ordres.mp4` (25 s) — Création OF + Filtres + Vue d'ensemble.
2. `clip_03_etapes.mp4` (27 s) — Étapes de Fabrication + Produit sortant + Finaliser l'étape.
3. `clip_04_matieres_stock.mp4` (27 s) — Matières & Stocks + Alerte/Disponible + Validation stock.
4. `clip_05_couts.mp4` (30 s) — Analyse des Coûts + Coût Unitaire de Revient + Détail par étape.
5. `clip_06_personnel.mp4` (27 s) — Ouvriers & Pointage + Prestations Hors Ordres + Récapitulatif Mensuel.

> *Astuce :* Prévoir 2 secondes de marge au début et à la fin de chaque capture pour faciliter les transitions au montage.

### Étape 2 : Créer le projet dans HeyGen (`16:9 Landscape — 1920×1080`)
Créer **7 scènes distinctes** dans l'éditeur HeyGen :
- **Scène 1 (22 s) :** Fond bleu nuit `#030A1C` + Avatar plein écran + Logo Élancé en fin de scène.
- **Scène 2 (23 s) :** Fond vidéo `clip_02_ordres.mp4` + Avatar en PiP (bas-droite) + Lower Third bas-gauche.
- **Scène 3 (25 s) :** Fond vidéo `clip_03_etapes.mp4` + Avatar en PiP + Lower Third.
- **Scène 4 (25 s) :** Fond vidéo `clip_04_matieres_stock.mp4` + Avatar en PiP + Lower Third.
- **Scène 5 (28 s) :** Fond vidéo `clip_05_couts.mp4` + Avatar en PiP + Lower Third (zoom sur Coût de Revient Unitaire).
- **Scène 6 (25 s) :** Fond vidéo `clip_06_personnel.mp4` + Avatar en PiP + Lower Third.
- **Scène 7 (17 s) :** Fond bleu nuit `#030A1C` + Avatar plein écran (12 s) puis carton final logo **Élancé / ACYA** + CTA (5 s).

### Étape 3 : Montage & Habillage (dans HeyGen ou CapCut / Premiere Pro)
Pour un rendu vraiment haut de gamme :
- **Option rapide (100 % HeyGen) :** Importer les captures déjà zoomées dans HeyGen, ajouter les textes Lower Thirds et la musique de fond directement dans HeyGen, puis exporter en `1080p MP4`.
- **Option Premium (HeyGen + CapCut / Premiere Pro / DaVinci Resolve) :**
  1. Exporter l'avatar HeyGen sur fond vert (ou alpha) par scène.
  2. Réaliser les zooms fluides (keyframes `100 % → 130 %`), les vignettes de focus sur les chiffres TND, les transitions `0,4 s` et les sous-titres dans votre logiciel de montage.
  3. Superposer l'avatar PiP proprement et mixer la musique corporate à `-22 dB`.

---

## 4. SOUS-TITRES & FORMATS DE DIFFUSION

- **Format principal (Site web, YouTube, LinkedIn, Démo commerciale) :** `16:9` (`1920 × 1080`), MP4 H.264, 30 fps.
- **Sous-titres recommandés :**
  - Activer des sous-titres propres en **français** ou **tunisien/français** pour les visionnages sans son sur LinkedIn et Facebook (plus de 60 % des vues B2B démarrent en mode muet).
  - Placer les sous-titres au centre-bas en veillant à ne pas masquer la dernière ligne des tableaux Élancé ni l'avatar PiP.

---

## 5. CHECKLIST DE VALIDATION AVANT PUBLICATION

- [ ] **Exactitude métier :** Chaque fonctionnalité montrée et citée correspond exactement à l'interface réelle d'Élancé (aucune promesse non implémentée).
- [ ] **Distinction comptable claire :** La scène 5 distingue bien le *Forfait MO Étapes* de la *MO Ouvriers (Sessions pointées)*, et la scène 6 précise que les *Prestations Hors Ordres* n'impactent pas le coût des ordres de fabrication.
- [ ] **Lisibilité des chiffres :** Tous les montants en `TND` (3 décimales) et les badges de statut sont parfaitement lisibles même sur écran smartphone.
- [ ] **Données propres :** Aucun nom de vrai client, aucune donnée sensible, aucun mot de passe ni URL de développement (`localhost`) visible dans les captures.
- [ ] **Audio équilibré :** Voix claire et naturelle, musique de fond discrète (`-22 dB`), aucune coupure brusque entre les scènes.
- [ ] **Identité visuelle :** Logo **Élancé**, palette `#030A1C` / `#2563EB` / `#06B6D4` / `#FBBF24`, et CTA final clair.
