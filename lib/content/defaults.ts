// The built-in wording for every page. The .yml files in /content override
// these; anything a .yml file leaves out (or the editor drops) falls back to
// the value here, so a missing line can never blank out part of the site.
//
// When you add a new piece of wording: add it here AND to the matching
// .yml file, so it shows up for editing.

export const defaultLabels = {
  "header": {
    "commissionsOpen": "Commissions open",
    "commissionsClosed": "Commissions closed"
  },
  "footer": {
    "rights": "All artwork is mine. Please do not repost."
  },
  "ageGate": {
    "notice": "Content notice",
    "title": "Adult artwork ahead",
    "body": "Some pieces on this site are marked 18+. They stay hidden unless you confirm you're an adult. Your choice lasts for this browser session only.",
    "confirm": "I'm 18 or older",
    "deny": "Keep it SFW",
    "toggleOn": "18+ on",
    "toggleOff": "18+ off",
    "badge": "18+"
  },
  "notFound": {
    "code": "404",
    "title": "Page not found",
    "body": "This page does not exist.",
    "button": "Back to the homepage"
  },
  "accessibility": {
    "artworkAlt": "Artwork by {artist}",
    "openArtwork": "Open artwork",
    "close": "Close",
    "nextPiece": "Next piece",
    "previousPiece": "Previous piece",
    "openMenu": "Open menu",
    "closeMenu": "Close menu",
    "showAdult": "Show 18+ artwork",
    "socialLinks": "Social links"
  }
};

export const defaultPageText = {
  "about": {
    "title": "About",
    "creditsTitle": "Selected credits",
    "whatIDoTitle": "What I do",
    "contactTitle": "Contact",
    "contactNote": "For commissions and collaborations:",
    "emailSubject": "Hello",
    "seoTitle": "About",
    "seoDescription": "About Aethy, a concept artist with 4+ years in the field and a love for anatomy and realism."
  },
  "characters": {
    "title": "Characters",
    "backToList": "All characters",
    "counter": "{n} of {total}",
    "lockedTitle": "18+ character",
    "lockedBody": "This character's page is adult-only. Turn on the 18+ toggle to view it.",
    "lockedButton": "I'm 18+, show me",
    "seoTitle": "Characters",
    "seoDescription": "Aethy's characters, reference sheets, anatomy, and lore.",
    "seoCharacter": "{name}, character reference and lore by {artist}.",
    "seoCharacterAdult": "{name}, character page.",
    "accessibility": {
      "viewPlate": "View plate {n}"
    }
  },
  "commissions": {
    "title": "Commissions",
    "statusOpen": "Currently open",
    "statusClosed": "Currently closed",
    "closedWithDetails": "Commissions are currently closed. The details below are kept up to date so you can plan for the next opening; follow my socials for the announcement.",
    "closedNoDetails": "Commissions are currently closed. Follow my socials for the announcement when they reopen.",
    "from": "from",
    "willDrawTitle": "I will draw",
    "wontDrawTitle": "I will not draw",
    "termsTitle": "Terms",
    "contactTitle": "Contact",
    "contactWithTiers": "Include references and the tier you are after.",
    "contactNoTiers": "Send references and what you have in mind for a quote.",
    "discordLine": "Or message {discord} on Discord.",
    "discordServerLink": "Join the Discord server",
    "emailSubject": "Commission inquiry",
    "pricingSheetAlt": "Commission pricing sheet",
    "exampleAlt": "{tier} example",
    "seoTitle": "Commissions",
    "seoDescription": "Commission tiers, prices, and terms for Aethy, freelance concept artist."
  },
  "gallery": {
    "title": "Work",
    "all": "All",
    "series": "Series",
    "openSeries": "Open the series page",
    "empty": "Nothing in this category yet.",
    "backToGallery": "All work",
    "seriesEmpty": "Nothing viewable in this series yet.",
    "untitledSeries": "Series {n}",
    "seoTitle": "Gallery",
    "seoDescription": "Finished works and studies by Aethy, anatomy studies, character design, illustration, and reference sheets.",
    "seoSeries": "A series by {artist}. {intro}",
    "accessibility": {
      "filterByCategory": "Filter by category",
      "filterBySeries": "Filter by series",
      "lightbox": "Artwork",
      "closeLightbox": "Close lightbox",
      "otherSeries": "Other series"
    }
  },
  "home": {
    "hero": {
      "contactButton": "Contact",
      "emailSubject": "Project inquiry",
      "imageAlt": "Figure study by {artist}",
      "drawOnLabel": "Figure study by {artist}, drawing itself in",
      "stagesLabel": "Figure study by {artist}, built up construction stage by construction stage"
    },
    "selectedWork": {
      "title": "Selected work",
      "link": "All work"
    },
    "process": {
      "title": "Process",
      "link": "See the breakdown",
      "stageAlt": "{name} stage",
      "openLabel": "Open the process breakdowns"
    },
    "characters": {
      "title": "Characters",
      "link": "All characters",
      "open": "Open the character page"
    },
    "credits": {
      "title": "Selected credits"
    },
    "contact": {
      "label": "Contact",
      "open": "Commissions are open.",
      "closed": "Commissions are closed. Inquiries are welcome.",
      "emailSubject": "Commission inquiry",
      "linkOpen": "Tiers and terms",
      "linkClosed": "What I offer"
    }
  },
  "patreon": {
    "title": "Patreon",
    "intro": "",
    "visitButton": "Support me on Patreon",
    "lockedLabel": "Patrons only",
    "lockedLink": "Unlock on Patreon",
    "publicLink": "View on Patreon",
    "play": "Play video",
    "open": "Open video",
    "empty": "No posts yet.",
    "seoTitle": "Patreon",
    "seoDescription": "Posts from Aethy's Patreon."
  },
  "process": {
    "title": "Process",
    "galleryLink": "Finished work",
    "stageCount": "{n} stages",
    "play": "Play",
    "pause": "Pause",
    "replay": "Replay",
    "lockedTitle": "18+ series",
    "lockedBody": "Turn on the 18+ toggle in the header to view this breakdown.",
    "seoTitle": "Process",
    "seoDescription": "Stage-by-stage breakdowns of how Aethy builds a piece, gesture and construction first, then line, colour, and light.",
    "accessibility": {
      "playLabel": "Play the build-up",
      "pauseLabel": "Pause the build-up",
      "stageLabel": "{title}, stage {n} of {total}, {name}",
      "stageAlt": "{title}, {name} stage"
    }
  },
  "updates": {
    "title": "Updates",
    "intro": "",
    "empty": "No updates yet.",
    "xTitle": "Latest from X",
    "xProfileLink": "Follow on X",
    "viewOnX": "View on X",
    "xVideo": "Video",
    "play": "Play video",
    "open": "Open video",
    "seoTitle": "Updates",
    "seoDescription": "News and updates from Aethy."
  },
  "videos": {
    "title": "Videos",
    "intro": "",
    "streamsTitle": "Streams",
    "videosTitle": "Videos",
    "tiktokTitle": "TikTok",
    "youtubeLink": "YouTube channel",
    "twitchLink": "Twitch channel",
    "tiktokLink": "TikTok profile",
    "watchOnTiktok": "Watch on TikTok",
    "play": "Play video",
    "open": "Open video",
    "empty": "No videos yet.",
    "seoTitle": "Videos",
    "seoDescription": "Stream recordings and videos by Aethy."
  }
};

export type Labels = typeof defaultLabels;
export type PageText = typeof defaultPageText;
