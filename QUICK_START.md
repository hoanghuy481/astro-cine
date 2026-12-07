# 🚀 Astro Cine - Quick Start Guide

## ✨ What's New?

Your Astro Cine streaming app has been enhanced based on **RoPhim** architecture with:

1. **Professional Video Player** (Artplayer) - Like YouTube
2. **Better Home Page** - Grid layout with filters
3. **Improved Episode Selection** - Visual episode browser
4. **Mobile Support** - Responsive design for all devices
5. **Modern Design** - Purple/Pink theme with animations

---

## 🎮 Using the Improvements

### Player Controls

When watching a video:
- **Spacebar** - Play/Pause
- **Arrow Keys** - Seek back/forward
- **Volume Button** - Adjust volume
- **CC Button** - Select subtitles
- **Settings Icon** - Customize subtitles
- **Fullscreen** - Double-click or click fullscreen button

### Subtitle Settings
- Font size slider (12px → 32px)
- Font family selector (Arial, Georgia, Courier, etc.)
- Color picker for text and background
- One-click to close

### Home Page
- **Grid/List Toggle** - Top right buttons
- **Category Filter** - Filter by genre
- **Search** - Find specific movies/series
- **Scroll to Top** - Bottom right button

### Episode Navigation
- **Season Buttons** - Select season
- **Episode Grid** - Click to watch
- **Previous/Next** - Navigate episodes
- **Stream Selection** - Multiple source options

---

## 📂 File Structure

```
cine/
├── src/
│   ├── components/
│   │   ├── Player.tsx           (old player - kept for reference)
│   │   ├── ArtPlayer.tsx        (NEW - professional player)
│   │   └── PosterCard.tsx
│   ├── pages/
│   │   ├── Home.tsx             (old - simple layout)
│   │   ├── HomeImproved.tsx     (NEW - grid + filters)
│   │   ├── Detail.tsx           (UPDATED - better layout)
│   │   ├── Addons.tsx
│   │   └── History.tsx
│   ├── App.tsx                  (UPDATED - mobile nav)
│   └── main.tsx
├── server/
│   └── index.js                 (Express + FFmpeg)
├── ROPHIM_IMPROVEMENTS.md       (NEW - detailed docs)
└── package.json
```

---

## 🔧 Installation & Running

### First Time Setup
```bash
# Install dependencies
npm install

# Run development server
npm run dev
# Opens on http://localhost:5173 (Vite frontend)
# Backend runs on http://localhost:3000

# Or build for production
npm run build
npm start
```

### Environment Variables
No special setup needed! The app works with Stremio add-ons out of the box.

---

## 🎨 Customization

### Change Player Theme Colors
Edit `/src/components/ArtPlayer.tsx`:
```typescript
// Look for this section and modify colors:
bg-purple-500/20    → bg-blue-500/20
text-purple-300     → text-blue-300
```

### Change Home Page Theme
Edit `/src/pages/HomeImproved.tsx`:
```typescript
// Update gradient colors:
from-purple-500     → from-blue-500
to-pink-500         → to-cyan-500
```

### Adjust Grid Columns
Edit `/src/pages/HomeImproved.tsx`:
```typescript
// Find this line and modify:
grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6
// Change numbers: grid-cols-2 sm:grid-cols-4 md:grid-cols-6
```

---

## 🎯 Key Features to Test

1. **Player**
   - [ ] Video plays correctly
   - [ ] Audio is audible
   - [ ] Subtitles appear
   - [ ] Settings panel opens
   - [ ] Progress saves

2. **Home Page**
   - [ ] Movies/series display in grid
   - [ ] Grid/list toggle works
   - [ ] Category filter works
   - [ ] Search finds items
   - [ ] Mobile layout is responsive

3. **Episodes**
   - [ ] Season selector shows all seasons
   - [ ] Episode grid displays correctly
   - [ ] Next/Previous buttons work
   - [ ] Clicking episode plays it

4. **Mobile**
   - [ ] Menu opens/closes
   - [ ] Grid adapts to screen size
   - [ ] Player is responsive
   - [ ] Touch targets are large enough

---

## 🐛 Troubleshooting

### Player Won't Play
1. Check if FFmpeg is installed: `ffmpeg -version`
2. Try a different stream source
3. Check browser console for errors (F12)
4. Clear browser cache and reload

### Subtitles Not Showing
1. Click CC button to select a subtitle
2. Click Settings icon to customize
3. Check if subtitle file is loading (Network tab in DevTools)
4. Try a different subtitle language

### Mobile Layout Broken
1. Clear browser cache
2. Force reload (Ctrl+Shift+R or Cmd+Shift+R)
3. Check if CSS compiled correctly: `npm run build`

### Add-ons Not Loading
1. Verify add-on URLs are correct
2. Check internet connection
3. Try a different add-on
4. See `/src/lib/stremio.ts` for debugging

---

## 🚀 Deployment Options

### Option 1: Vercel (Recommended)
```bash
# Create .vercelignore file
node_modules
server
.git

# Deploy
vercel --prod
```

### Option 2: Docker
```bash
docker build -t astro-cine .
docker run -p 3000:3000 astro-cine
```

### Option 3: Traditional Hosting
```bash
npm run build
# Upload dist/ folder to hosting
# Configure reverse proxy to backend
```

---

## 📊 Performance Tips

1. **Image Optimization**: Lazy load posters
2. **Code Splitting**: Use dynamic imports for heavy routes
3. **Caching**: Browser cache subtitles and metadata
4. **CDN**: Serve static files from CDN
5. **Compression**: Enable gzip on server

---

## 🔐 Security Notes

- Never store API keys in frontend code
- Use environment variables for sensitive data
- Validate all user inputs
- Use HTTPS in production
- Regularly update dependencies: `npm audit fix`

---

## 📚 Useful Resources

- **Stremio Documentation**: https://stremio.github.io/api/
- **Artplayer Docs**: https://artplayer.org
- **React Best Practices**: https://react.dev
- **Tailwind CSS**: https://tailwindcss.com
- **TypeScript Guide**: https://www.typescriptlang.org/docs

---

## 💬 Need Help?

1. Check the error message in browser console (F12)
2. Look at network requests (DevTools Network tab)
3. Review server logs (`npm run dev` output)
4. Check add-on configuration
5. Try with a different add-on source

---

## 🎉 Enjoy Your Enhanced Astro Cine!

The app is now ready to use with:
- ✅ Professional video player
- ✅ Better content discovery
- ✅ Responsive design
- ✅ Subtitle customization
- ✅ Modern UI/UX

**Happy streaming!** 🍿

---

**Version**: 2.6.0  
**Last Updated**: December 7, 2026
