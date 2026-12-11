// EDIT HERE. This module stays on the server; visitors need a session to read it.
import type { Catalog, Title } from "../src/types.ts";
import type { ProfileId } from "./auth.ts";
import { kindOfDays, kindOfDaysCover, kindOfDaysMedia } from "./kindOfDays.js";

type CatalogTitle = Title & { profileOnly?: ProfileId };
export const catalog: Omit<Catalog, "titles"> & { titles: CatalogTitle[] } = {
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
          duration: "89s",
          "mediaId": "20-intro",
          subtitles: [{ mediaId: "20-intro-subtitles-en", language: "en", label: "English" }]
        },
        {
          id: "wishes",
          title: "There's love at home",
          description:
            "Birthday wishes from the brothers and birthgivers.",
          duration: "8m",
          "mediaId": "20-home",
          subtitles: [{ mediaId: "20-home-subtitles-en", language: "en", label: "English / Yoruba" }],
        },
        {
          id: "wishes-abroad",
          title: "There's love abroad",
          description:
            "Birthday wishes from everyone Rejoice loves, whom she loves as well.",
          duration: "17m",
          mediaId: "20-abroad",
          subtitles: [{ mediaId: "20-abroad-subtitles-en", language: "en", label: "English / Yoruba" }],
        },
      ],
    },
    {
      id: "becoming",
      title: "Becoming Rejoice",
      subtitle: "Every great story has a beginning.",
      category: "film",
      year: "2006—",
      duration: "2m",
      artwork: "/api/index?action=media&id=becoming-rejoice-cover",
      videoId: "becoming-rejoice-video",
      color: "#a15e33",
      label: "ARLIX ORIGINAL",
      tags: ["Growing up", "Life stories", "Nostalgic"],
      description:
        "From the earliest memories to the person she is becoming. A short film of our dear Rejoice's building blocks.",
    },
    {
      "id": "arike",
      "title": "ÀRÍKẸ́",
      "subtitle": "Meet Rejoice Temiloluwa Adewale",
      "category": "series",
      "year": "2026",
      "duration": "4 episodes",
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
          "description": "The Tiktoker who went viral once, and serves us quality content.",
          "duration": "208s",
          "mediaId": "arike-ep1",
          "thumbnailId": "arike-ep1-thumbnail"
        },
        {
          "id": "episode-2",
          "title": "Episode 2: Chief Justice",
          "description": "From intention to oath to service. She's Southeastern's SGA Chief Justice",
          "duration": "5m",
          "mediaId": "arike-ep2",
          "thumbnailId": "arike-ep2-thumbnail"
        },
        {
          "id": "episode-3",
          "title": "Episode 3: The Goofball",
          "description": "Trust her to always bring the vibe. A whole lot of fun, her",
          "duration": "3m",
          "mediaId": "arike-ep3",
          "thumbnailId": "arike-ep3-thumbnail"
        },
        {
          "id": "episode-4",
          "title": "Episode 4: Slayyy",
          "description": "Face card of astronomical magnitude. The fearfully and wonderfully made.",
          "duration": "126s",
          "mediaId": "arike-ep4",
          "thumbnailId": "arike-ep4-thumbnail"
        }
      ]
    },
    {
      id: "dear-rejoice",
      profileOnly: "rejoice",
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
        "Dear Rejoice Temiloluwa Adewale,",
        "We met under a \"coincidental\" set of circumstances, really divinely arranged. And I am glad we did. I'm glad you exist. I am glad you're the love of my life.",
        "It has been the ride of my life. I really can't imagine a world which we never met. A world where I don't see your beautiful face, smile, and laugh everyday.",
        "There is so much to say, and everything being said today, you deserve them and more.",
        "You have shown up for your people, and you have shown up for me. You get to experience that in reverse today. I hope you feel loved, appreciated, and celebrated.",
        "Keep being yourself, and keep being the best version of yourself. You are a gift to this world, and I am glad you exist.",
        "You are strong. Nothing can dim your light. Nothing will dim your light. You're a woman blessed among women. You're covered and favoured by the Father of Light",
        "I love you. I am rooting for you. I am always here for you. I am incredibly proud of you.",
        "I pray we spend many more decades together. Say \"I do\" with these guys as witnesses, with God as the seal.",
        "With all the love,\nSamuel",
      ],
    },
    {
      id: "our-kind-of-days",
      profileOnly: "rejoice",
      title: "Our Kind of Days",
      subtitle: "No script. Just us.",
      category: "film",
      year: "The good years",
      duration: kindOfDays.length + " memories",
      artwork: "/api/index?action=media&id=" + kindOfDaysCover,
      color: "#687468",
      tags: ["Friendship", "Unscripted", "Feel-good"],
      description:
        "A reel of moments from the days you wish you could replay.",
      reel: kindOfDays,
    },
    {
      id: "twenty-reasons",
      profileOnly: "rejoice",
      title: "20 Reasons",
      subtitle: "Twenty of many more",
      category: "letter",
      year: "For Rejoice",
      duration: "20 little notes",
      artwork: "/art/roses.jpg",
      color: "#802732",
      tags: ["Love notes", "A little surprise", "Twenty"],
      description:
        "Twenty reasons you make life better. For me. For all of us. Twenty reasons Rejoice is special.",
      letter: [
        "You're beautiful. God took His time to sculpt you, and we get to witness the masterpiece that you are.",
        "You're intelligent. A beautiful mind. My genius lawyer.",
        "You're caring. You care about your people, and you're willing to do anything for them",
        "You're careful. You think about the details, and you are very meticulous.",
        "You're funny.",
        "You're favoured. Favour does surround you like a shield. A grace follows you, and it is evident in your the things that fall into place for you.",
        "You're inspirational. You inspire me to be a better person, and you inspire others to be the best versions of themselves.",
        "You're colourful. You add beauty to everyone's day, and you make life more vibrant.",
        "You're stylish. EVERYTHING looks good on you! And one reason I look forward to seeing you everyday is how good you look. Slayyy fr.",
        "You're Godly. My WOG! Our minister! The darling of heaven.",
        "You're strong. Many hurdles you have faced, and all of them you have successfully crossed with strength!",
        "You're helpful. You always go out of your way to help others, and it doesn't go unnoticed.",
        "You're ambitious. You have big dreams and the drive to make them a reality.",
        "You're determined. You don't take no for an answer, and you're willing to try until you achieve those big ambitions.",
        "You're authentic. You're not afraid to just be yourself, and it works out beautifully.",
        "You're confident. You show inspiring audacity and pursue what the improbable with courage. (Un)coinicidentally, the odds are always in your favour.",
        "You're protective. You always look out for your people... Latifah can attest. Side eye.",
        "You're cute. You're face card? 100. Smile? Heavenly. Voice? Angelic.",
        "You're my love. I mean, yup. I love you. And it is comforting to know you love me too. You're my favourite person!",
        "You're unique. What can I say more babe? You're one in a million and my/our/the world's a better place because you're in it!",
      ],
    },
    {
      id: "love-on-lens",
      title: "Love on Lens",
      subtitle: "",
      description: "My favorite shots of my favorite muse.",
      category: "gallery",
      year: "2024-2026",
      duration: "86s",
      artwork: "/api/index?action=media&id=lol-cover",
      videoId: "lol-video",
      color: "#b57c36",
      tags: ["Shots", "Photo album", "Soft moments"],
      gallery: [],
    },
  ],
};

function visibleTo(title: CatalogTitle, profile: ProfileId) {
  return !title.profileOnly || title.profileOnly === profile;
}

export function titlesForProfile(profile: ProfileId): Title[] {
  return catalog.titles.filter(title => visibleTo(title, profile))
    .map(({ profileOnly: _, ...title }) => title);
}

export function mediaVisibleToProfile(id: string, profile: ProfileId) {
  const owners = catalog.titles.filter(title => {
    const artwork = new URL(title.artwork, "http://localhost");
    return (artwork.pathname === "/api/index" && artwork.searchParams.get("action") === "media" && artwork.searchParams.get("id") === id) ||
      title.videoId === id || title.subtitles?.some(track => track.mediaId === id) ||
      title.gallery?.some(photo => photo.mediaId === id) ||
      title.reel?.some(item => item.mediaId === id || (item.kind === "video" && item.posterId === id)) ||
      title.episodes?.some(episode => episode.mediaId === id || episode.thumbnailId === id ||
        episode.subtitles?.some(track => track.mediaId === id));
  });
  return !owners.length || owners.some(title => visibleTo(title, profile));
}

// Personal files NEVER go in public/ or src/. Add opaque IDs here, then use those
// IDs in artwork (/api/index?action=media&id=...), videoId, episodes, gallery or a reel.
export const media: Record<string, { pathname: string; contentType: string }> =
  {
    ...kindOfDaysMedia,
    "arlix-intro": {
      pathname: "intro-audio/arlix-intro.m4a",
      contentType: "audio/mp4",
    },
    "arlix-watch-intro": {
      pathname: "intro-audio/arlix-intro.mp4",
      contentType: "video/mp4",
    },
    "becoming-rejoice-cover": {
      pathname: "becoming-rejoice/cover.jpg",
      contentType: "image/jpeg",
    },
    "becoming-rejoice-video": {
      pathname: "becoming-rejoice/video.mp4",
      contentType: "video/mp4",
    },
    "arike-ep1": {
      pathname: "arike-omo-adewale/ep1.mp4",
      contentType: "video/mp4",
    },
    "arike-ep2": {
      pathname: "arike-omo-adewale/ep2.mp4",
      contentType: "video/mp4",
    },
    "arike-ep3": {
      pathname: "arike-omo-adewale/ep3.mp4",
      contentType: "video/mp4",
    },
    "arike-ep4": {
      pathname: "arike-omo-adewale/ep4.mp4",
      contentType: "video/mp4",
    },
    "arike-ep1-thumbnail": {
      pathname: "arike-omo-adewale/thumbnails/episode-1.webp",
      contentType: "image/webp",
    },
    "arike-ep2-thumbnail": {
      pathname: "arike-omo-adewale/thumbnails/episode-2.webp",
      contentType: "image/webp",
    },
    "arike-ep3-thumbnail": {
      pathname: "arike-omo-adewale/thumbnails/episode-3.webp",
      contentType: "image/webp",
    },
    "arike-ep4-thumbnail": {
      pathname: "arike-omo-adewale/thumbnails/episode-4.webp",
      contentType: "image/webp",
    },
    "arike-cover": {  
        pathname: "arike-omo-adewale/cover.jpg",
        contentType: "image/jpeg",
      },
    "20-intro-subtitles-en": {
      pathname: "season-20/intro/video.en.vtt",
      contentType: "text/vtt",
    },
    "20-intro": {
        pathname: "season-20/intro/video.mp4",
        contentType: "video/mp4",
      },
    "20-home": {
      pathname: "season-20/home/video.mp4",
      contentType: "video/mp4",
    },
    "20-home-subtitles-en": {
      pathname: "season-20/home/video.en.vtt",
      contentType: "text/vtt",
    },
    "20-abroad": {
      pathname: "season-20/abroad/video.mp4",
      contentType: "video/mp4",
    },
    "20-abroad-subtitles-en": {
      pathname: "season-20/abroad/video.en.vtt",
      contentType: "text/vtt",
    },

    "lol-video": {
      pathname: "love-on-lens/video.mp4",
      contentType: "video/mp4",
    },
    "lol-cover": {
      pathname: "love-on-lens/cover.jpg",
      contentType: "image/jpeg",
    },
    };
    // 'birthday-film': { pathname: 'rejoice/birthday-film.mp4', contentType: 'video/mp4' },
    // 'childhood-01': { pathname: 'rejoice/childhood-01.jpg', contentType: 'image/jpeg' },
