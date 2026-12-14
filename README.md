# 🚀 Naresh Suthar | Full Stack Developer Portfolio

<div align="center">

### Modern • Fast • Responsive • Creative

A premium personal portfolio built with modern frontend technologies, smooth animations, and a clean UI to showcase projects, skills, and experience of Naresh Suthar, a Computer Science Engineering student at Parul University.

<p>
  <a href="https://nareshsuthar.me">
    <img src="https://img.shields.io/badge/🌐_Live_Demo-Visit_Website-00C853?style=for-the-badge" />
  </a>
  <a href="https://github.com/naresh-sutharr/portfolio">
    <img src="https://img.shields.io/badge/GitHub-Repository-181717?style=for-the-badge&logo=github" />
  </a>
</p>

</div>

---

## ✨ Preview

> A modern portfolio crafted to leave a strong first impression with smooth animations, responsive layouts, elegant typography, and a premium user experience. SEO optimized to rank #1 for "Naresh Suthar".

### 🔗 Live Website

**https://nareshsuthar.me**

---

# 🛠 Tech Stack

| Technology | Purpose |
|------------|----------|
| HTML5 | Semantic Structure & SEO |
| CSS3 | Styling & Glassmorphism |
| Bootstrap 5 | Responsive Grid |
| JavaScript | Interactivity |
| GSAP | Animations |
| Schema (JSON-LD) | Google Knowledge Graph SEO |

---

# 🚀 Deployment (GitHub Pages & Custom Domain)

### Step 1: Code Upload Karo

Aap Terminal / VS Code se neeche diye gaye commands chala sakte ho:

```bash
git init
git add .
git commit -m "Initial portfolio commit"
git branch -M main
git remote add origin https://github.com/naresh-sutharr/portfolio.git
git push -u origin main
```

### Step 2: Domain & GitHub Pages Setup (Sabse Zaroori Step)

Code push hone ke baad:

1. Repository ki **Settings (⚙️)** tab me jao.
2. Left menu se **Pages** par click karo.
3. Build and deployment me:
   - **Source:** Deploy from a branch
   - **Branch:** `main` select karo aur `/ (root)` set karke **Save** kar do.
4. Custom domain section me:
   - Box me type karo: `nareshsuthar.me`
   - **Save** par click karo. (Isse aapki repo me automatic ek CNAME file add ho jayegi).
5. **Enforce HTTPS** checkbox par tick ✅ kar do.

Aapka poora setup complete ho gaya hai! Nayi repo setup hone ke baad 5-10 minute me aapki website **https://nareshsuthar.me** par live dikhne lagegi!

---

# 🔧 Updating the site

The site is still plain HTML/CSS/JS served by GitHub Pages, but the files the
page loads are produced by a small build script. **After any change, run the
build and commit its output too.**

```bash
npm install                    # once (Node.js 18+)
pip install fonttools brotli   # once (used to subset the icon font)
npm run build                  # regenerate everything below
```

| You edit | Build writes |
|----------|--------------|
| `assets/css/*.css` (main, custom, sections, fonts, …) | `assets/css/styles.min.css` |
| `assets/js/*.js` (main, custom-gsap, site, certificates, …) | `assets/js/bundle.min.js` |
| `data/*.json` | the Experience / Achievements / Hackathons / Certificates sections inside `index.html` |
| images listed in `build/build.mjs` | `.webp` copies next to them |

Text inside the generated block of `index.html` (between `BEGIN generated:sections`
and `END generated:sections`) is overwritten by the build. Edit `data/*.json` instead.

### Add a certificate

1. Put the original file (PNG/JPG/WebP or PDF) in `assets/certificates/hackathons/` or `assets/certificates/courses/`.
2. In `data/certificates.json`, set `file` on its entry (or add a new entry with `category` `"hackathon"` or `"course"`).
   Use the exact award wording from the certificate for `title`. For a PDF, also add a `thumbnail` image of page 1.
3. `npm run build`. Entries with `"file": null` are placeholders and never appear on the site.

Hackathon cards show a **View Certificate** button automatically once their certificate (`certificate` id in `data/hackathons.json`) has a file.

### Add the HackIndia poster

Save it as e.g. `assets/images/achievements/hackindia-poster.png`, set `"poster"` to that path in
`data/achievements.json`, and run `npm run build`.

---

# 👨‍💻 Developer

**Naresh Suthar**

- **Portfolio:** https://nareshsuthar.me
- **LinkedIn:** https://linkedin.com/in/naresh-suthar-579b00365/
- **GitHub:** https://github.com/naresh-sutharr

<div align="center">

Made with ❤️ by **Naresh Suthar**

</div>
