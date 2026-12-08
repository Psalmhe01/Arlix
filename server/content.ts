// EDIT HERE. This module stays on the server; visitors need a session to read it.
import type { Catalog } from "../src/types.ts";
export const catalog: Catalog = {
  // Midnight in Chicago on December 11. Change the offset/time if the celebration is elsewhere.
  premiereAt: "2026-12-11T00:00:00-06:00",
  profiles: [
    {
      id: "rejoice",
      name: "Rejoice",
      caption: "The main character",
      color: "#b90b1b",
    },
    {
      id: "guests",
      name: "Her people",
      caption: "The supporting cast",
      color: "#4a4a55",
    },
  ],
  titles: [
    {
      id: "season-20",
      title: "Twenty",
      subtitle: "A Rejoice Birthday Special",
      category: "premiere",
      year: "2026",
      duration: "Birthday special",
      artwork: "/art/sparklers.jpg",
      color: "#a6131d",
      label: "DEC 11 · PREMIERE",
      tags: ["A new chapter", "Celebration", "Made for Rejoice"],
      description:
        "This one is for Rejoice, by the ones she loves. A birthday special to celebrate a special woman, and the next chapter of her story.",
      episodes: [
        {
          id: "opening",
          title: "Pilot",
          description:
            "A birthday wish from Onítèmi, to his Olólùfé.",
          duration: "Coming Dec 11",
          "mediaId": "20-video",
          subtitles: [{ mediaId: "20-subtitles-en", language: "en", label: "English" }]
        },
        {
          id: "wishes",
          title: "There's love at home",
          description:
            "Birthday wishes from the brothers and birthgivers.",
          duration: "Coming Dec 11",
        },
        {
          id: "wishes-abroad",
          title: "There's love abroad",
          description:
            "Birthday wishes from everyone Rejoice loves, whom she loves as well.",
          duration: "Coming Dec 11",
        },
      ],
    },
    {
      id: "becoming",
      title: "Becoming Rejoice",
      subtitle: "Every great story has a beginning.",
      category: "film",
      year: "2006—",
      duration: "51s",
      artwork: "/api/index?action=media&id=becoming-rejoice-cover",
      videoId: "becoming-rejoice-video",
      color: "#a15e33",
      label: "ARLIX ORIGINAL",
      tags: ["Growing up", "Life stories", "Nostalgic"],
      description:
        "From the earliest memories to the person she is becoming. A film celebrating Rejoice, one unforgettable moment at a time.",
    },
    {
      "id": "arike",
      "title": "ÀRÍKẸ́",
      "subtitle": "Meet Rejoice Temiloluwa Adewale",
      "category": "series",
      "year": "2026",
      "duration": "5 episodes",
      "artwork": "/api/index?action=media&id=arike-cover",
      "color": "#874f50",
      "tags": [
        "Original series",
        "Everyday magic",
        "Favorites"
      ],
      "description": "Same Rejoice, multiple shades.",
      "episodes": [
        {
          "id": "episode-1",
          "title": "Episode 1: The Influencer",
          "description": "The ÀRÍKẸ́ intro. A first look at another shade of Rejoice.",
          "duration": "208s",
          "mediaId": "arike-ep1"
        },
        {
          "id": "episode-2",
          "title": "Episode 2: Akorin Ogo",
          "description": "The ÀRÍKẸ́ intro. A first look at another shade of Rejoice.",
          "duration": "30s",
          "mediaId": "arike-video"
        },
        {
          "id": "episode-3",
          "title": "Episode 3: The Goofball",
          "description": "The ÀRÍKẸ́ intro. A first look at another shade of Rejoice.",
          "duration": "30s",
          "mediaId": "arike-video"
        },
        {
          "id": "episode-4",
          "title": "Episode 4: Slayyy",
          "description": "The ÀRÍKẸ́ intro. A first look at another shade of Rejoice.",
          "duration": "126s",
          "mediaId": "arike-ep4"
        }
      ]
    },
    {
      id: "dear-rejoice",
      title: "Dear Rejoice",
      subtitle: "Some things are better said in a letter.",
      category: "letter",
      year: "2026",
      duration: "A letter for you",
      artwork: "/art/letters.jpg",
      color: "#6b4831",
      label: "WITH LOVE",
      tags: ["Letters", "Heartfelt", "Just for you"],
      description:
        "Words to keep, from people who are glad she exists. Open an envelope. Stay a little while.",
      letter: [
        "Dear Rejoice,",
        "This is where your letter begins. Tell her about a memory you keep coming back to, something you admire about her, or a moment when she made your world a little brighter.",
        "There is no perfect way to say it. Just say it like you mean it. Replace these words with your own before the birthday premiere.",
        "With all the love,\nYour person",
      ],
    },
    {
      id: "our-kind-of-days",
      title: "Our Kind of Days",
      subtitle: "No script. Just us.",
      category: "film",
      year: "The good years",
      duration: "Memory reel",
      artwork: "/art/friends.jpg",
      color: "#687468",
      tags: ["Friendship", "Unscripted", "Feel-good"],
      description:
        "The adventures, the inside jokes, the spontaneous plans. A home for a video made from the days you wish you could replay.",
      episodes: [
        {
          id: "reel",
          title: "The good-day reel",
          description:
            "Connect a private video to this episode to bring the memories to life.",
          duration: "Your video",
        },
      ],
    },
    {
      id: "twenty-reasons",
      title: "20 Reasons",
      subtitle: "And honestly, we could keep going.",
      category: "letter",
      year: "For Rejoice",
      duration: "20 little notes",
      artwork: "/art/roses.jpg",
      color: "#802732",
      tags: ["Love notes", "A little surprise", "Twenty"],
      description:
        "Twenty reasons she makes life better. Write your own, make them specific, and let this become a little time capsule.",
      letter: [
        "One. The way you make an ordinary day feel special.",
        "Two. The stories only you could tell.",
        "Three. The person you are becoming.",
        "Your turn. Replace these sample notes with twenty things you love about Rejoice.",
      ],
    },
    {
      id: "golden-hour",
      title: "Golden Hour",
      subtitle: "A life, in beautiful little frames.",
      category: "gallery",
      year: "Collected moments",
      duration: "Photo stories",
      artwork: "/art/golden.jpg",
      color: "#b57c36",
      tags: ["Sunsets", "Photo album", "Soft moments"],
      description:
        "For the moments you wanted to hold onto a little longer. Replace these placeholders with photos from her world.",
      gallery: [],
    },
  ],
};

// Personal files NEVER go in public/ or src/. Add opaque IDs here, then use those
// IDs in artwork (/api/index?action=media&id=...), videoId, episodes or gallery.
export const media: Record<string, { pathname: string; contentType: string }> =
  {
    "becoming-rejoice-cover": {
      pathname: "becoming-rejoice/cover.jpg",
      contentType: "image/jpeg",
    },
    "becoming-rejoice-video": {
      pathname: "becoming-rejoice/video.mp4",
      contentType: "video/mp4",
    },
    "arike-video": {
      pathname: "arike-omo-adewale/video.mp4",
      contentType: "video/mp4",
    },
    "arike-ep1": {
      pathname: "arike-omo-adewale/ep1.mp4",
      contentType: "video/mp4",
    },
    "arike-ep4": {
      pathname: "arike-omo-adewale/ep4.mp4",
      contentType: "video/mp4",
    },
    "arike-cover": {  
        pathname: "arike-omo-adewale/cover.jpg",
        contentType: "image/jpeg",
      },
    "20-subtitles-en": {
      pathname: "season-20/video.en.vtt",
      contentType: "text/vtt",
    },
    "20-video": {  
        pathname: "season-20/video.mp4",
        contentType: "video/mp4",
      },
    };
    // 'birthday-film': { pathname: 'rejoice/birthday-film.mp4', contentType: 'video/mp4' },
    // 'childhood-01': { pathname: 'rejoice/childhood-01.jpg', contentType: 'image/jpeg' },
