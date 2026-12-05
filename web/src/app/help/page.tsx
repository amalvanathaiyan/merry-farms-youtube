"use client"
/* Help: how to use Merry Frames Studio, in plain words, one topic per section (opened one at a time), in Tamil or
 * English (each person's choice). Each point is written in both; **bold** marks a button or a place in the app. */
import { ChevronDown } from "lucide-react"
import { Fragment } from "react"
import { SectionHeader } from "@/components/section-header"
import { useChannels } from "@/lib/channels"
import { useT } from "@/lib/i18n"

type Text = { en: string; ta: string }
type Topic = { id?: string; title: Text; numbered?: boolean; points: Text[] }

const TOPICS: Topic[] = [
  {
    id: "start",
    title: { en: "Start here: a new studio and channel, step by step", ta: "இங்கே தொடங்குங்கள்: புதிய ஸ்டுடியோ, சேனல், படிப்படியாக" },
    numbered: true,
    points: [
      { en: "**Sign up**: open **merry-frames-studio.vercel.app** → **Sign up**. Type your name, email, a password (keep it: your laptop needs it too) and your studio or channel name. You can sign in and start at once. (If Merry Frames is reviewing new studios at the time, the app says so, and videos are made once it is approved, usually within a day.)",
        ta: "**பதிவு செய்யுங்கள்**: **merry-frames-studio.vercel.app** திறந்து → **Sign up**. உங்கள் பெயர், மின்னஞ்சல், கடவுச்சொல் (நினைவில் வையுங்கள்: லேப்டாப்புக்கும் தேவை), ஸ்டுடியோ அல்லது சேனல் பெயரைத் தட்டச்சு செய்யுங்கள். உடனே உள்நுழைந்து தொடங்கலாம். (அப்போது Merry Frames புதிய ஸ்டுடியோக்களைச் சரிபார்த்துக்கொண்டிருந்தால் செயலி அதைச் சொல்லும்; ஒப்புதலுக்குப் பின் வீடியோக்கள் உருவாகும், பொதுவாக ஒரு நாளுக்குள்.)" },
      { en: "**Install the app on your phone**: in the browser's menu choose **Add to Home screen** (or **Install app**). Open it from the icon from now on.",
        ta: "**போனில் செயலியை நிறுவுங்கள்**: உலாவியின் மெனுவில் **Add to Home screen** (அல்லது **Install app**) தேர்ந்தெடுங்கள். இனி அந்த ஐகானிலிருந்து திறங்கள்." },
      { en: "**Add your channel**: More → **Channels** → **Add a channel**. Its name, its handle (e.g. @MyChannel), a playlist name and hashtags → **Save**.",
        ta: "**உங்கள் சேனலைச் சேருங்கள்**: மேலும் → **சேனல்கள்** → **சேனலைச் சேர்**. அதன் பெயர், handle (எ.கா. @MyChannel), பிளேலிஸ்ட் பெயர், ஹேஷ்டேக்குகள் → **சேமி**." },
      { en: "**Ask for your logo, opening and ending, and frames**: on that channel → **Ask Merry Frames for these**, tick what you want, write what we should know (your colours, style) → **Send**. Send your logo picture to Merry Frames too. When it is ready, Merry Frames switches it on for your channel and the ticks turn green; until then videos are made without them.",
        ta: "**லோகோ, தொடக்கம், முடிவு, ஃப்ரேம்களைக் கேளுங்கள்**: அந்தச் சேனலில் → **இவற்றை Merry Frames-இடம் கேள்**, வேண்டியதை டிக் செய்து, நாங்கள் அறிய வேண்டியதை (நிறங்கள், பாணி) எழுதி → **அனுப்பு**. உங்கள் லோகோ படத்தையும் Merry Frames-க்கு அனுப்புங்கள். தயாரானதும் Merry Frames உங்கள் சேனலுக்கு இயக்கும், டிக்குகள் பச்சையாகும்; அதுவரை அவை இல்லாமல் வீடியோக்கள் உருவாகும்." },
      { en: "**Your laptop**: a Windows 10 or 11 laptop with about 20 GB free. It makes your videos, so it must be on (and awake) while it works; editing works on any phone.",
        ta: "**உங்கள் லேப்டாப்**: சுமார் 20 GB இடம் உள்ள Windows 10 அல்லது 11 லேப்டாப். அதுதான் வீடியோக்களை உருவாக்கும், எனவே வேலை செய்யும்போது இயங்க (தூங்காமல்) வேண்டும்; திருத்துவது எந்தப் போனிலும் முடியும்." },
      { en: "**Set up the laptop**: on the laptop open the app → More → **Laptops** → choose whether you use Google Drive → **Download the setup file** → open it. If Windows warns, tap **More info → Run anyway**. Type your app password. The first time takes 10 to 20 minutes; it starts by itself whenever you sign in to Windows. The laptop then shows as **on** in More → Laptops.",
        ta: "**லேப்டாப்பை அமையுங்கள்**: லேப்டாப்பில் செயலியைத் திறந்து → மேலும் → **லேப்டாப்புகள்** → Google Drive பயன்படுத்துகிறீர்களா எனத் தேர்ந்து → **அமைப்புக் கோப்பைப் பதிவிறக்கு** → அதைத் திறங்கள். Windows எச்சரித்தால் **More info → Run anyway** தட்டுங்கள். செயலியின் கடவுச்சொல்லைத் தட்டச்சு செய்யுங்கள். முதல் முறை 10 முதல் 20 நிமிடங்கள் ஆகும்; Windows-இல் நுழையும் ஒவ்வொரு முறையும் தானாகத் தொடங்கும். பின்னர் மேலும் → லேப்டாப்புகளில் அது **இயங்குகிறது** எனக் காட்டும்." },
      { en: "**Add clips**: Clips → **Add clips** → **From this phone or laptop** (any size, no Google account needed). Or the Google Drive app → your clips folder → **+ → Upload**, or drop videos in **Videos\\Merry Frames Inbox** on the laptop.",
        ta: "**கிளிப்புகளைச் சேருங்கள்**: கிளிப் → **கிளிப்புகளைச் சேர்** → **இந்தப் போன் அல்லது லேப்டாப்பிலிருந்து** (எந்த அளவும், Google கணக்கு தேவையில்லை). அல்லது Google Drive செயலி → உங்கள் கிளிப்புகள் ஃபோல்டர் → **+ → Upload**, அல்லது லேப்டாப்பில் **Videos\\Merry Frames Inbox** ஃபோல்டரில் வீடியோக்களைப் போடுங்கள்." },
      { en: "**Make your first video**: Home → **New video** → choose the clips → **Build video**. Watch the draft, change what you like in the editor (with frames: type the **Headline in the frame**), then **Ready to upload ✓**. The laptop makes the full-quality video.",
        ta: "**முதல் வீடியோவை உருவாக்குங்கள்**: முகப்பு → **புதிய வீடியோ** → கிளிப்புகளைத் தேர்ந்து → **வீடியோவை உருவாக்கு**. வரைவைப் பார்த்து, எடிட்டரில் விரும்பியதை மாற்றுங்கள் (ஃப்ரேம்கள் இருந்தால்: **ஃப்ரேமில் தலைப்புச் செய்தி** தட்டச்சு செய்யுங்கள்), பின்னர் **பதிவேற்றத் தயார் ✓**. லேப்டாப் முழுத் தர வீடியோவை உருவாக்கும்." },
      { en: "**Upload it yourself (works from day one)**: on the laptop open the video in the app → **Download for YouTube** → **Download the video** (and **Thumbnail**), copy the title, description and tags. In YouTube Studio: **Create → Upload videos** → choose the file, paste them, add the thumbnail → publish.",
        ta: "**நீங்களே பதிவேற்றுங்கள் (முதல் நாளிலிருந்தே)**: லேப்டாப்பில் செயலியில் அந்த வீடியோவைத் திறந்து → **YouTube-க்குப் பதிவிறக்கு** → **வீடியோவைப் பதிவிறக்கு** (மற்றும் **தம்ப்நெயில்**), தலைப்பு, விளக்கம், குறிச்சொற்களை நகலெடுங்கள். YouTube Studio-வில்: **Create → Upload videos** → கோப்பைத் தேர்ந்து, அவற்றை ஒட்டி, தம்ப்நெயிலைச் சேர்த்து → வெளியிடுங்கள்." },
      { en: "**Optional: voice-overs in your own voice**: install **My voice** on the laptop and train it on 10 minutes of your reading: the topic **My voice: trained voices** below.",
        ta: "**விருப்பம்: உங்கள் சொந்தக் குரலில் குரல்வழி**: லேப்டாப்பில் **என் குரல்** நிறுவி, 10 நிமிடம் நீங்கள் படித்ததில் பயிற்றுவியுங்கள்: கீழே உள்ள **என் குரல்: பயிற்றுவித்த குரல்கள்** தலைப்பு." },
      { en: "**Optional: let the laptop upload by itself**: either Merry Frames switches on uploads with its Google Cloud for your studio (ask them; they also add your channel's Google account), or you make your own free Google Cloud project: the next topic, **Uploading by the laptop: your own Google Cloud**. Your own project always wins when both are there.",
        ta: "**விருப்பம்: லேப்டாப்பே பதிவேற்றட்டும்**: Merry Frames தன் Google Cloud மூலம் உங்கள் ஸ்டுடியோவுக்குப் பதிவேற்றத்தை இயக்கலாம் (அவர்களிடம் கேளுங்கள்; உங்கள் சேனலின் Google கணக்கையும் அவர்கள் சேர்ப்பார்கள்), அல்லது உங்கள் சொந்த இலவச Google Cloud திட்டத்தை உருவாக்கலாம்: அடுத்த தலைப்பு, **லேப்டாப் பதிவேற்றம்: உங்கள் சொந்த Google Cloud**. இரண்டும் இருந்தால் உங்கள் சொந்தத் திட்டமே பயன்படும்." },
    ],
  },
  {
    id: "google-cloud",
    title: { en: "Uploading by the laptop: your own Google Cloud (optional, free)", ta: "லேப்டாப் பதிவேற்றம்: உங்கள் சொந்த Google Cloud (விருப்பம், இலவசம்)" },
    numbered: true,
    points: [
      { en: "Do this **on your studio's laptop**, signed in to Google with **the account that owns your YouTube channel**. It is free; no card is needed. About 15 minutes, once.",
        ta: "இதை **உங்கள் ஸ்டுடியோ லேப்டாப்பில்**, **உங்கள் YouTube சேனலுக்குச் சொந்தமான கணக்கில்** Google-இல் நுழைந்து செய்யுங்கள். இலவசம்; கார்டு தேவையில்லை. சுமார் 15 நிமிடங்கள், ஒருமுறை மட்டும்." },
      { en: "Open **console.cloud.google.com** → the project list at the top → **New project** → a name (e.g. My studio uploads) → **Create**, and make sure it is the chosen project.",
        ta: "**console.cloud.google.com** திறந்து → மேலே திட்டப் பட்டியல் → **New project** → ஒரு பெயர் (எ.கா. My studio uploads) → **Create**, அதுவே தேர்ந்தெடுக்கப்பட்ட திட்டம் என உறுதிசெய்யுங்கள்." },
      { en: "**APIs & Services → Library** → search **YouTube Data API v3** → **Enable**.",
        ta: "**APIs & Services → Library** → **YouTube Data API v3** தேடி → **Enable**." },
      { en: "**Google Auth Platform** (the OAuth consent screen) → **Get started**: app name (e.g. My studio uploads), your email → **Audience: External** → your email again → agree → **Create**.",
        ta: "**Google Auth Platform** (OAuth consent screen) → **Get started**: செயலியின் பெயர் (எ.கா. My studio uploads), உங்கள் மின்னஞ்சல் → **Audience: External** → மீண்டும் உங்கள் மின்னஞ்சல் → ஒப்புக்கொண்டு → **Create**." },
      { en: "**Audience → Test users → Add users**: the Google account that owns the channel → **Save**.",
        ta: "**Audience → Test users → Add users**: சேனலுக்குச் சொந்தமான Google கணக்கு → **Save**." },
      { en: "**Data access → Add or remove scopes**: tick **…/auth/youtube.upload** and **…/auth/youtube.force-ssl** (search youtube) → **Update → Save**.",
        ta: "**Data access → Add or remove scopes**: **…/auth/youtube.upload**, **…/auth/youtube.force-ssl** இரண்டையும் டிக் செய்யுங்கள் (youtube எனத் தேடுங்கள்) → **Update → Save**." },
      { en: "**Clients → Create client** → Application type **Desktop app** → **Create** → **Download JSON**. Leave the file (client_secret_….json) in **Downloads**: the laptop takes it by itself. Never send this file to anyone.",
        ta: "**Clients → Create client** → Application type **Desktop app** → **Create** → **Download JSON**. அந்தக் கோப்பை (client_secret_….json) **Downloads**-இலேயே விடுங்கள்: லேப்டாப் தானாக எடுத்துக்கொள்ளும். இந்தக் கோப்பை யாருக்கும் அனுப்பாதீர்கள்." },
      { en: "In the app on the laptop: More → **Channels** → your channel → next to your laptop **Connect**. Google's sign-in opens: choose the channel's account. On **Google hasn't verified this app** tap **Continue** (it is your own app), allow both, then **Test**: it shows your channel's name.",
        ta: "லேப்டாப்பில் செயலியில்: மேலும் → **சேனல்கள்** → உங்கள் சேனல் → உங்கள் லேப்டாப்புக்கு அருகில் **இணை**. Google உள்நுழைவு திறக்கும்: சேனலின் கணக்கைத் தேர்ந்தெடுங்கள். **Google hasn't verified this app** வந்தால் **Continue** தட்டுங்கள் (இது உங்கள் சொந்தச் செயலி), இரண்டையும் அனுமதித்து, பின்னர் **சோதி**: உங்கள் சேனலின் பெயரைக் காட்டும்." },
      { en: "Now **Ready to upload ✓ → Approve and send** uploads by itself at the chosen time. While the Google app is in **Testing**, Google asks you to sign in again every 7 days (**Connect again**). To stop that: Google Auth Platform → **Audience → Publish app**; it stays unverified, which is fine for your own channel.",
        ta: "இனி **பதிவேற்றத் தயார் ✓ → ஒப்புதல் கொடுத்து அனுப்பு** தேர்ந்த நேரத்தில் தானாகப் பதிவேற்றும். Google செயலி **Testing**-இல் இருக்கும்வரை 7 நாளுக்கு ஒருமுறை மீண்டும் நுழையக் கேட்கும் (**மீண்டும் இணை**). அதை நிறுத்த: Google Auth Platform → **Audience → Publish app**; சரிபார்க்கப்படாமலே இருக்கும், உங்கள் சொந்தச் சேனலுக்கு அது பரவாயில்லை." },
      { en: "Limits: Google allows each project about 100 uploads a day, plenty for one channel. If an uploaded video ever shows as **locked private**, Google wants its free YouTube API audit for your project; until then upload by hand (**Download for YouTube**).",
        ta: "வரம்புகள்: ஒவ்வொரு திட்டத்துக்கும் Google நாளுக்குச் சுமார் 100 பதிவேற்றங்களை அனுமதிக்கிறது, ஒரு சேனலுக்கு அது போதுமானது. பதிவேற்றிய வீடியோ எப்போதாவது **locked private** எனக் காட்டினால், உங்கள் திட்டத்துக்கு Google-இன் இலவச YouTube API தணிக்கை தேவை; அதுவரை நீங்களே பதிவேற்றுங்கள் (**YouTube-க்குப் பதிவிறக்கு**)." },
    ],
  },
  {
    title: { en: "How a video is made, start to finish", ta: "ஒரு வீடியோ உருவாகும் விதம், தொடக்கம் முதல் முடிவு வரை" },
    numbered: true,
    points: [
      { en: "**Film** on a phone or camera: long videos held sideways, Shorts upright. Nobody needs to speak.",
        ta: "போன் அல்லது கேமராவில் **படம் எடுங்கள்**: நீண்ட வீடியோவுக்குப் போனைப் படுக்கவைத்து, Shorts-க்கு நிமிர்த்தி. யாரும் பேச வேண்டியதில்லை." },
      { en: "**Add the clips**: Clips → **Add clips** → **From this phone or laptop** (or your Google Drive clips folder, if you use one). Your laptop takes them by itself.",
        ta: "**கிளிப்புகளைச் சேருங்கள்**: கிளிப் → **கிளிப்புகளைச் சேர்** → **இந்தப் போன் அல்லது லேப்டாப்பிலிருந்து** (அல்லது பயன்படுத்தினால் உங்கள் Google Drive கிளிப்புகள் ஃபோல்டர்). உங்கள் லேப்டாப் தானாகவே எடுத்துக்கொள்ளும்." },
      { en: "On **Home**, tap **Make a video from the new clips** (or **New video** to choose clips). Leave **Claude writes them** chosen and press **Build video**. A name is optional.",
        ta: "**முகப்பில்** **புதிய கிளிப்புகள் கொண்டு வீடியோ உருவாக்கு** தட்டுங்கள் (அல்லது கிளிப்புகளைத் தேர்ந்தெடுக்க **புதிய வீடியோ**). **Claude எழுதட்டும்** தேர்விலேயே விட்டு **வீடியோவை உருவாக்கு** அழுத்துங்கள். பெயர் விருப்பம்." },
      { en: "The laptop does the rest by itself: trims the clips, Claude writes the voice-over, titles, description, tags and picks music, and the video is built with the best moment, the channel's opening and ending. The progress bar shows how far it is.",
        ta: "மீதியை லேப்டாப் தானே செய்யும்: கிளிப்புகளை வெட்டும், Claude குரல்வழி, தலைப்புகள், விளக்கம், டேக்குகளை எழுதி இசையைத் தேர்ந்தெடுக்கும், சிறந்த தருணம், சேனலின் தொடக்கம், முடிவுடன் வீடியோ உருவாகும். எவ்வளவு முடிந்தது என்று முன்னேற்றப் பட்டை காட்டும்." },
      { en: "**Watch** the draft and read Claude's review. To change something: **Change something** opens the editor.",
        ta: "வரைவைப் **பாருங்கள்**, Claude-இன் மதிப்பாய்வைப் படியுங்கள். ஏதாவது மாற்ற: **ஏதாவது மாற்று** எடிட்டரைத் திறக்கும்." },
      { en: "Press **Ready to upload**: tick the channels, keep **At the best time**, press **Approve and send**. The laptop makes the full quality and uploads each channel at its time by itself.",
        ta: "**பதிவேற்றத் தயார்** அழுத்துங்கள்: சேனல்களை டிக் செய்து, **சிறந்த நேரத்தில்** என்பதையே வைத்து, **ஒப்புதல் கொடுத்து அனுப்பு** அழுத்துங்கள். லேப்டாப் முழுத் தரத்தை உருவாக்கி, ஒவ்வொரு சேனலையும் அதன் நேரத்தில் தானாகப் பதிவேற்றும்." },
    ],
  },
  {
    title: { en: "Adding clips", ta: "கிளிப்புகளைச் சேர்ப்பது" },
    points: [
      { en: "**From this phone or laptop** (every studio, no Google account needed): Clips → Add clips → **Add videos or photos from this device**. The original file is sent, any size; your laptop puts it under the day it was filmed.",
        ta: "**இந்தப் போன் அல்லது லேப்டாப்பிலிருந்து** (எல்லா ஸ்டுடியோக்களுக்கும், Google கணக்கு தேவையில்லை): கிளிப் → கிளிப்புகளைச் சேர் → **இந்தச் சாதனத்திலிருந்து வீடியோக்களைச் சேர்**. அசல் கோப்பு அனுப்பப்படும், எந்த அளவும்; படம் எடுத்த நாளின் கீழ் உங்கள் லேப்டாப் சேர்க்கும்." },
      { en: "**Your own Google Drive** (if you use it): the clips folder named in Settings → Clips, in My Drive of the Google account your laptop's Google Drive uses. From the Google Drive app on the phone: the folder → **+ → Upload**. The laptop's Google Drive brings them in.",
        ta: "**உங்கள் சொந்த Google Drive** (பயன்படுத்தினால்): அமைப்புகள் → கிளிப்புகளில் உள்ள பெயருடைய ஃபோல்டர், உங்கள் லேப்டாப்பின் Google Drive பயன்படுத்தும் Google கணக்கின் My Drive-இல். போனில் Google Drive செயலியில்: அந்த ஃபோல்டர் → **+ → Upload**. லேப்டாப்பின் Google Drive அவற்றைக் கொண்டு வரும்." },
      { en: "**Setting up your laptop**: More → Laptops → **Download the setup file**, open it on your Windows laptop and type your app password. It installs everything (and Google Drive, if you choose it) and starts by itself.",
        ta: "**உங்கள் லேப்டாப்பை அமைக்க**: மேலும் → லேப்டாப்புகள் → **அமைப்புக் கோப்பைப் பதிவிறக்கு**, உங்கள் Windows லேப்டாப்பில் திறந்து செயலியின் கடவுச்சொல்லைத் தட்டச்சு செய்யுங்கள். அது எல்லாவற்றையும் நிறுவும் (தேர்ந்தெடுத்தால் Google Drive-ஐயும்), தானாகவே தொடங்கும்." },
      { en: "**Videos already on a laptop**: drop them in the folder **Videos\\Merry Frames Inbox**; they are moved into the clips by themselves.",
        ta: "**ஏற்கனவே லேப்டாப்பில் உள்ள வீடியோக்கள்**: **Videos\\Merry Frames Inbox** ஃபோல்டரில் போடுங்கள்; அவை தானாகக் கிளிப்புகளுக்குள் நகரும்." },
      { en: "Never send clips through WhatsApp or the gallery's share button: that shrinks them (the app then shows **⚠ low resolution**).",
        ta: "கிளிப்புகளை WhatsApp அல்லது கேலரியின் பகிர்வு பொத்தான் வழியாக அனுப்பாதீர்கள்: அது அவற்றைச் சுருக்கிவிடும் (அப்போது செயலி **⚠ குறைந்த தெளிவு** காட்டும்)." },
      { en: "A laptop without Google Drive keeps its own clip library; the clips are then only on that laptop.",
        ta: "Google Drive இல்லாத லேப்டாப் தனக்கென ஒரு கிளிப் நூலகத்தை வைத்துக்கொள்ளும்; அப்போது கிளிப்புகள் அந்த லேப்டாப்பில் மட்டுமே இருக்கும்." },
    ],
  },
  {
    title: { en: "The menu", ta: "மெனு" },
    points: [
      { en: "**Today**: what needs you now, whether a laptop is on, today's shots.",
        ta: "**இன்று**: இப்போது நீங்கள் செய்ய வேண்டியவை, லேப்டாப் இயங்குகிறதா, இன்றைய காட்சிகள்." },
      { en: "**Clips**: every clip by day: not used yet, in which video, or already on YouTube; with quality warnings.",
        ta: "**கிளிப்**: நாள்வாரியாக எல்லாக் கிளிப்புகளும்: இன்னும் பயன்படுத்தாதவை, எந்த வீடியோவில், அல்லது ஏற்கனவே யூடியூபில்; தர எச்சரிக்கைகளுடன்." },
      { en: "**Videos**: every video and where it is: working on, ready, on YouTube.",
        ta: "**வீடியோ**: ஒவ்வொரு வீடியோவும் எந்த நிலையில்: வேலையில், தயார், யூடியூபில்." },
      { en: "**Upload**: finished videos waiting for YouTube, with their planned date and time.",
        ta: "**பதிவேற்றம்**: யூடியூபுக்குக் காத்திருக்கும் முடிந்த வீடியோக்கள், திட்டமிட்ட தேதி, நேரத்துடன்." },
      { en: "**More**: this help, channels, music, the shooting plan, storage, laptops, Claude, colours and text.",
        ta: "**மேலும்**: இந்த உதவி, சேனல்கள், இசை, படப்பிடிப்புத் திட்டம், சேமிப்பிடம், லேப்டாப்புகள், Claude, நிறங்களும் எழுத்தும்." },
    ],
  },
  {
    title: { en: "Channels", ta: "சேனல்கள்" },
    points: [
      { en: "Videos can go to **any number of YouTube channels**. **More → Channels** adds, changes or removes one: name, handle, playlist, hashtags, tags and colours.",
        ta: "வீடியோக்கள் **எத்தனை யூடியூப் சேனல்களுக்கும்** செல்லலாம். **மேலும் → சேனல்கள்** பகுதியில் சேனலைச் சேர்க்கலாம், மாற்றலாம், நீக்கலாம்: பெயர், ஹேண்டில், பிளேலிஸ்ட், ஹேஷ்டேக்குகள், டேக்குகள், நிறங்கள்." },
      { en: "Each new video chooses its channels (**For which channels**); it is built, described and uploaded only for those.",
        ta: "ஒவ்வொரு புதிய வீடியோவும் தன் சேனல்களைத் தேர்ந்தெடுக்கும் (**எந்தச் சேனல்களுக்கு**); அவற்றுக்கு மட்டுமே உருவாக்கி, விளக்கம் எழுதி, பதிவேற்றப்படும்." },
      { en: "A new channel needs no art: until its folder on the laptop has an opening, ending or Shorts badge, its videos are made without them.",
        ta: "புதிய சேனலுக்குப் படங்கள் தேவையில்லை: லேப்டாப்பில் அதன் ஃபோல்டரில் தொடக்கம், முடிவு அல்லது Shorts குறி வரும் வரை, அவை இல்லாமலே வீடியோக்கள் உருவாகும்." },
    ],
  },
  {
    title: { en: "The editor", ta: "எடிட்டர்" },
    points: [
      { en: "It plays the real clip (a small copy). **Play piece** plays just the chosen piece; **−1 s** / **+1 s** move a little.",
        ta: "உண்மையான கிளிப்பை (சிறிய நகல்) இயக்கும். **பகுதியை இயக்கு** தேர்ந்த பகுதியை மட்டும் இயக்கும்; **−1 s** / **+1 s** சிறிது நகர்த்தும்." },
      { en: "**Start here** and **End here** set where the piece starts and ends; **Split here** cuts it in two.",
        ta: "**இங்கே தொடங்கு**, **இங்கே முடி** பகுதியின் தொடக்கத்தையும் முடிவையும் அமைக்கும்; **இங்கே பிரி** அதை இரண்டாக்கும்." },
      { en: "The strip under the player shows the pieces in order. Tap one to choose it; move, copy or remove it; **+** adds a piece from another clip.",
        ta: "பிளேயரின் கீழுள்ள பட்டை பகுதிகளை வரிசையாகக் காட்டும். ஒன்றைத் தொட்டுத் தேர்ந்தெடுங்கள்; நகர்த்தலாம், நகலெடுக்கலாம், நீக்கலாம்; **+** வேறு கிளிப்பிலிருந்து பகுதியைச் சேர்க்கும்." },
      { en: "For each piece: the Tamil **voice-over line** (**Hear it** plays it in a few seconds), **text on screen**, **speed**, and how loud the clip's own sound is.",
        ta: "ஒவ்வொரு பகுதிக்கும்: தமிழ் **குரல் வரி** (**கேள்** சில விநாடிகளில் இயக்கும்), **திரையில் எழுத்து**, **வேகம்**, கிளிப்பின் சொந்த ஒலியின் அளவு." },
      { en: "**Save** keeps the changes; **Save and build a draft** also asks a laptop for a new version to watch.",
        ta: "**சேமி** மாற்றங்களை வைத்துக்கொள்ளும்; **சேமித்து வரைவை உருவாக்கு** பார்ப்பதற்குப் புதிய பதிப்பையும் லேப்டாப்பிடம் கேட்கும்." },
    ],
  },
  {
    title: { en: "Your own voice, sound tracks and frames", ta: "உங்கள் குரல், ஒலித் தடங்கள், சட்டங்கள்" },
    points: [
      { en: "**Record my voice** (in a piece): after 3-2-1 the piece plays without sound while you speak, so the words land on the right pictures. **Listen**, **Record again** or delete it.",
        ta: "**என் குரலைப் பதிவு செய்** (ஒரு பகுதியில்): 3-2-1-க்குப் பிறகு நீங்கள் பேசும்போது பகுதி ஒலியின்றி ஓடும்; வார்த்தைகள் சரியான படங்களில் விழும். **கேளுங்கள்**, **மீண்டும் பதிவு செய்**, அல்லது நீக்கு." },
      { en: "Each piece chooses its voice: **App voice** (made from the written line), **My recording**, or **No voice**. The written line is always the subtitles.",
        ta: "ஒவ்வொரு பகுதியும் தன் குரலைத் தேர்ந்தெடுக்கும்: **செயலியின் குரல்** (எழுதிய வரியிலிருந்து), **என் பதிவு**, அல்லது **குரல் இல்லை**. எழுதிய வரி எப்போதும் வசனமாக வரும்." },
      { en: "Under the pieces, the **sound tracks** show what plays where: pictures, original sound, voice and music. **Sound mix** sets how loud each one is in the whole video.",
        ta: "பகுதிகளின் கீழ் **ஒலித் தடங்கள்** எது எங்கே ஒலிக்கிறது என்று காட்டும்: படங்கள், அசல் ஒலி, குரல், இசை. **ஒலிக் கலவை** முழு வீடியோவிலும் ஒவ்வொன்றின் அளவை அமைக்கும்." },
      { en: "Frame by frame: **−1 frame** / **+1 frame**, the time shown as minutes:seconds:frame, and a slider to any frame. On a laptop: space plays, , and . move one frame, ← → one second, I start, O end, S split.",
        ta: "சட்டம் சட்டமாக: **−1 சட்டம்** / **+1 சட்டம்**, நேரம் நிமிடம்:விநாடி:சட்டம் என, எந்தச் சட்டத்துக்கும் செல்லும் பட்டை. லேப்டாப்பில்: space இயக்கு, , . ஒரு சட்டம், ← → ஒரு விநாடி, I தொடக்கம், O முடிவு, S பிரி." },
      { en: "**Photos** work like clips: pick them on New video or add them with **+** (from any day). A photo is shown for a few seconds with a slow zoom.",
        ta: "**படங்கள்** கிளிப்புகள் போலவே: புதிய வீடியோவில் தேர்ந்தெடுக்கலாம் அல்லது **+** மூலம் (எந்த நாளிலிருந்தும்) சேர்க்கலாம். படம் சில விநாடிகள் மெதுவான பெரிதாக்கலுடன் காட்டப்படும்." },
    ],
  },
  {
    title: { en: "Before uploading: the content check", ta: "பதிவேற்றும் முன்: உள்ளடக்கச் சரிபார்ப்பு" },
    points: [
      { en: "After every draft the laptop checks, without AI: words YouTube treats as sensitive (injury, dead animals, medicines, weapons, misleading claims; and your own list in Settings), flashing pictures, background sound that could bring a copyright claim, and children on screen.",
        ta: "ஒவ்வொரு வரைவுக்குப் பிறகும் லேப்டாப் AI இல்லாமல் சரிபார்க்கும்: யூடியூப் உணர்வுப்பூர்வமாகக் கருதும் சொற்கள் (காயம், இறந்த விலங்குகள், மருந்துகள், ஆயுதங்கள், தவறான கூற்றுகள்; அமைப்புகளில் உங்கள் பட்டியலும்), மின்னும் படங்கள், காப்புரிமைப் புகார் தரக்கூடிய பின்னணி ஒலி, திரையில் குழந்தைகள்." },
      { en: "Findings appear under **Before uploading** on the Watch tab. Look at each and tick **I looked; it is fine**; **Ready to upload** waits until then. With Claude in automatic mode, **Ask Claude to check too**.",
        ta: "கண்டவை பார் பகுதியில் **பதிவேற்றும் முன்** கீழ் வரும். ஒவ்வொன்றையும் பார்த்து **பார்த்தேன்; சரியாக உள்ளது** குறியிடுங்கள்; அதுவரை **பதிவேற்றத் தயார்** காத்திருக்கும். Claude தானியங்கி முறையில் இருந்தால் **Claude-இடமும் சரிபார்க்கக் கேள்**." },
    ],
  },
  {
    title: { en: "Settings, channels and the Art studio", ta: "அமைப்புகள், சேனல்கள், கலைக்கூடம்" },
    points: [
      { en: "**More → Settings**: the voice and speed for new videos, the © mark, the usual upload time, your own words for the content check, automatic clean-up, and how the app is connected.",
        ta: "**மேலும் → அமைப்புகள்**: புதிய வீடியோக்களின் குரலும் வேகமும், © குறி, வழக்கமான பதிவேற்ற நேரம், உள்ளடக்கச் சரிபார்ப்புக்கான உங்கள் சொற்கள், தானியங்கி சுத்தம், செயலி இணைப்பு விவரம்." },
      { en: "**More → Channels**: per laptop, **Test** shows the channel's name and numbers; **Connect** opens Google's sign-in on that laptop (someone must be there); **Disconnect** removes the access.",
        ta: "**மேலும் → சேனல்கள்**: ஒவ்வொரு லேப்டாப்புக்கும், **சோதி** சேனலின் பெயரையும் எண்ணிக்கைகளையும் காட்டும்; **இணை** அந்த லேப்டாப்பில் Google உள்நுழைவைத் திறக்கும் (அங்கே ஒருவர் இருக்க வேண்டும்); **துண்டி** அனுமதியை நீக்கும்." },
      { en: "**More → Art studio**: every channel's pictures and animations. To refresh one, write what to change and **Ask Claude for a preview**; **Use it** puts it in place (the old one is kept), **No** sets it aside. The Merry Egg itself never changes.",
        ta: "**மேலும் → கலைக்கூடம்**: ஒவ்வொரு சேனலின் படங்களும் அசைவுப் படங்களும். ஒன்றைப் புதுப்பிக்க, என்ன மாற்ற வேண்டும் என்று எழுதி **Claude-இடம் முன்னோட்டம் கேள்**; **இதைப் பயன்படுத்து** அதைப் பொருத்தும் (பழையது வைக்கப்படும்), **வேண்டாம்** ஒதுக்கும். Merry Egg ஒருபோதும் மாறாது." },
    ],
  },
  {
    title: { en: "Details, music and the thumbnail", ta: "விவரங்கள், இசை, தம்ப்நெயில்" },
    points: [
      { en: "**Details**: titles, the day (a badge on the thumbnail), one of three thumbnails, whether the long video starts with its best moment, the name strap, a description per channel and tags.",
        ta: "**விவரங்கள்**: தலைப்புகள், நாள் (தம்ப்நெயிலில் குறி), மூன்றில் ஒரு தம்ப்நெயில், நீண்ட வீடியோ சிறந்த தருணத்துடன் தொடங்க வேண்டுமா, பெயர்ப் பட்டை, ஒவ்வொரு சேனலுக்கும் விளக்கம், டேக்குகள்." },
      { en: "**Fill in automatically** writes the descriptions (with chapters, the other channels and the copyright line) and tags from templates, without AI.",
        ta: "**தானாக நிரப்பு** விளக்கங்களையும் (அத்தியாயங்கள், மற்ற சேனல்கள், காப்புரிமை வரியுடன்) டேக்குகளையும் வார்ப்புருக்களிலிருந்து AI இல்லாமல் எழுதும்." },
      { en: "**Background music**: choose a track and how loud. It plays quietly under the clips, dips while the voice speaks, and fades in and out.",
        ta: "**பின்னணி இசை**: இசையையும் அதன் அளவையும் தேர்ந்தெடுங்கள். கிளிப்புகளின் கீழ் மெதுவாக ஒலிக்கும், குரல் பேசும்போது குறையும், மெல்லத் தொடங்கி மெல்ல முடியும்." },
      { en: "**More → Music** holds the tracks: listen, add from this device, or drop them in a laptop's **Music\\Merry Frames Music** folder. Use free tracks only, such as the YouTube Audio Library's “No attribution required”.",
        ta: "**மேலும் → இசை** பகுதியில் இசைகள் இருக்கும்: கேட்கலாம், இந்தச் சாதனத்திலிருந்து சேர்க்கலாம், அல்லது லேப்டாப்பின் **Music\\Merry Frames Music** ஃபோல்டரில் போடலாம். இலவச இசை மட்டும், எ.கா. YouTube Audio Library-இன் “No attribution required”." },
      { en: "Changes show in the next build (**Edit → Rebuild**).",
        ta: "மாற்றங்கள் அடுத்த உருவாக்கத்தில் தெரியும் (**திருத்து → மீண்டும் உருவாக்கு**)." },
    ],
  },
  {
    title: { en: "Crisp picture and sound", ta: "தெளிவான படமும் ஒலியும்" },
    points: [
      { en: "**Make it crisp** (in Edit, on by default): shaky pieces are steadied, dark ones brightened, everything sharpened a little; background noise is reduced and the clip's sound goes quiet while the voice speaks.",
        ta: "**தெளிவாக்கு** (திருத்து பகுதியில், இயல்பாக இயக்கத்தில்): ஆடும் பகுதிகள் நிலைப்படுத்தப்படும், இருண்டவை ஒளியூட்டப்படும், எல்லாம் சற்றுக் கூர்மையாகும்; பின்னணி இரைச்சல் குறையும், குரல் பேசும்போது கிளிப்பின் ஒலி குறையும்." },
      { en: "Drafts are 720p so they are quick; the full quality (long videos at 1440p) is made once, at **Ready to upload**.",
        ta: "வரைவுகள் விரைவாக வர 720p-யில்; முழுத் தரம் (நீண்ட வீடியோக்கள் 1440p) **பதிவேற்றத் தயார்** அழுத்தும்போது ஒருமுறை உருவாகும்." },
      { en: "**Trim again automatically** (in Edit) lets the laptop choose the pieces again, keeping titles, details and music.",
        ta: "**மீண்டும் தானாக வெட்டு** (திருத்து பகுதியில்) பகுதிகளை லேப்டாப் மீண்டும் தேர்ந்தெடுக்கும்; தலைப்புகள், விவரங்கள், இசை அப்படியே இருக்கும்." },
    ],
  },
  {
    id: "publishing",
    title: { en: "Publishing to YouTube", ta: "யூடியூபில் பதிவேற்றம்" },
    points: [
      { en: "In **Upload**, give each ready video a time per channel (or **One a day**). A laptop sends it by itself: private until that time, then public. **Send to YouTube now** does it at once.",
        ta: "**பதிவேற்றம்** பகுதியில் தயாரான ஒவ்வொரு வீடியோவுக்கும் சேனல்வாரியாக நேரம் கொடுங்கள் (அல்லது **நாளுக்கு ஒன்று, நேரம்**). லேப்டாப் தானாக அனுப்பும்: அந்த நேரம் வரை தனிப்பட்டது, பிறகு பொது. **இப்போதே யூடியூபுக்கு அனுப்பு** உடனே அனுப்பும்." },
      { en: "Each upload gets the title, the description with the copyright line, the tags, the chosen thumbnail, Tamil captions and the channel's playlist.",
        ta: "ஒவ்வொரு பதிவேற்றத்துக்கும் தலைப்பு, காப்புரிமை வரியுடன் விளக்கம், டேக்குகள், தேர்ந்த தம்ப்நெயில், தமிழ் வசனங்கள், சேனலின் பிளேலிஸ்ட் சேரும்." },
      { en: "Under **On YouTube**: the links, **Pause** (make private) and **Delete from YouTube**.",
        ta: "**யூடியூபில்** பகுதியில்: இணைப்புகள், **நிறுத்து** (தனிப்பட்டதாக்கு), **யூடியூபிலிருந்து நீக்கு**." },
      { en: "**Connecting a channel** (once per laptop): put the Google Cloud client file in place and run **tools\\youtube.py connect <channel id>** (each channel's id is on More → Channels), signing in with that channel's Google account. Steps: docs\\setup-youtube.md.",
        ta: "**சேனலை இணைப்பது** (ஒவ்வொரு லேப்டாப்பிலும் ஒருமுறை): Google Cloud கிளையன்ட் கோப்பை வைத்து **tools\\youtube.py connect <சேனல் அடையாளம்>** இயக்குங்கள் (அடையாளம் மேலும் → சேனல்கள் பகுதியில்), அந்தச் சேனலின் Google கணக்கில் உள்நுழைந்து. படிகள்: docs\\setup-youtube.md." },
      { en: "Custom thumbnails need the channel to be phone-verified in YouTube Studio. The free YouTube allowance is about six uploads a day in total.",
        ta: "தனிப்பயன் தம்ப்நெயிலுக்குச் சேனல் YouTube Studio-வில் போன் மூலம் சரிபார்க்கப்பட வேண்டும். இலவச யூடியூப் அனுமதி மொத்தம் நாளுக்கு ஏறத்தாழ ஆறு பதிவேற்றங்கள்." },
    ],
  },
  {
    title: { en: "Signing in", ta: "உள்நுழைவு" },
    points: [
      { en: "**Email or username** + password: for owners. Set your password and a username in More → **Password and sign-in**.",
        ta: "**மின்னஞ்சல் அல்லது பயனர்பெயர்** + கடவுச்சொல்: உரிமையாளர்களுக்கு. கடவுச்சொல்லையும் பயனர்பெயரையும் மேலும் → **கடவுச்சொல், உள்நுழைவு** பகுதியில் அமையுங்கள்." },
      { en: "**Family ID** + password: for family members, no email needed. The owner adds them on the same page (Family ID, name, role, first password) and gives a new password if they forget it.",
        ta: "**குடும்ப அடையாளம்** + கடவுச்சொல்: குடும்ப உறுப்பினர்களுக்கு, மின்னஞ்சல் தேவையில்லை. உரிமையாளர் அதே பக்கத்தில் சேர்ப்பார் (அடையாளம், பெயர், பங்கு, முதல் கடவுச்சொல்); மறந்தால் புதியது தருவார்." },
      { en: "Roles: **owner** (everything, including people), **editor** (clips, videos, uploads), **viewer** (watch only).",
        ta: "பங்குகள்: **உரிமையாளர்** (நபர்கள் உட்பட எல்லாம்), **திருத்துபவர்** (கிளிப்புகள், வீடியோக்கள், பதிவேற்றம்), **பார்வையாளர்** (பார்க்க மட்டும்)." },
      { en: "**Forgot password?** emails a link to set a new one. The **Email code** tab still works for anyone without a password.",
        ta: "**கடவுச்சொல் மறந்ததா?** புதியது அமைக்க இணைப்பை மின்னஞ்சல் செய்யும். கடவுச்சொல் இல்லாதவர்களுக்கு **மின்னஞ்சல் குறியீடு** இன்னும் வேலை செய்யும்." },
    ],
  },
  {
    title: { en: "Big files on the laptop (saving Supabase space)", ta: "லேப்டாப்பில் பெரிய கோப்புகள் (Supabase இடத்தை மிச்சப்படுத்த)" },
    points: [
      { en: "Settings → **Where big files are kept**: **Online** (every device can watch everything) or **On this studio's laptop** (the editor's clip copies and the drafts stay on the laptop).",
        ta: "அமைப்புகள் → **பெரிய கோப்புகள் எங்கே வைக்கப்படும்**: **ஆன்லைன்** (எல்லாச் சாதனங்களும் எல்லாவற்றையும் பார்க்கலாம்) அல்லது **இந்த ஸ்டுடியோவின் லேப்டாப்பில்** (எடிட்டரின் கிளிப் நகல்களும் வரைவுகளும் லேப்டாப்பிலேயே)." },
      { en: "On the laptop, the app plays them straight from the laptop. Phones get small copies (switch off to save even more; then watch drafts on the laptop).",
        ta: "லேப்டாப்பில் செயலி அவற்றை நேரடியாக இயக்கும். போன்களுக்குச் சிறிய நகல்கள் கிடைக்கும் (இன்னும் மிச்சப்படுத்த அணைக்கலாம்; அப்போது வரைவுகளை லேப்டாப்பில் பாருங்கள்)." },
      { en: "Every device keeps what it has played once, so it is not downloaded again; Settings shows the space and can free it.",
        ta: "ஒவ்வொரு சாதனமும் ஒருமுறை இயக்கியதை வைத்துக்கொள்ளும்; மீண்டும் பதிவிறக்கத் தேவையில்லை. அமைப்புகளில் அந்த இடத்தைப் பார்க்கலாம், விடுவிக்கலாம்." },
      { en: "A family or creator can use their own laptop: on it run **tools\\setup-laptop.ps1 -Tenant <studio>** (with the owner's email, or **-FamilyId**).",
        ta: "ஒரு குடும்பமோ படைப்பாளரோ தங்கள் சொந்த லேப்டாப்பைப் பயன்படுத்தலாம்: அதில் **tools\\setup-laptop.ps1 -Tenant <ஸ்டுடியோ>** இயக்குங்கள் (உரிமையாளரின் மின்னஞ்சல், அல்லது **-FamilyId**)." },
    ],
  },
  {
    title: { en: "Claude (AI help)", ta: "Claude (AI உதவி)" },
    points: [
      { en: "Claude is optional. A normal video needs none: the laptop picks the best part of each clip by itself.",
        ta: "Claude விருப்பத்துக்குரியது. சாதாரண வீடியோவுக்குத் தேவையில்லை: ஒவ்வொரு கிளிப்பின் சிறந்த பகுதியை லேப்டாப் தானே தேர்ந்தெடுக்கும்." },
      { en: "In **Edit**, **Suggest** asks Claude to write the Tamil lines, titles and descriptions from pictures of the clips and the facts you wrote. You check everything before it is used.",
        ta: "**திருத்து** பகுதியில், **பரிந்துரை** கிளிப்புகளின் படங்களிலிருந்தும் நீங்கள் எழுதிய தகவல்களிலிருந்தும் தமிழ் வரிகள், தலைப்புகள், விளக்கங்களை எழுத Claude-இடம் கேட்கும். பயன்படுத்தும் முன் எல்லாவற்றையும் நீங்கள் சரிபார்க்கலாம்." },
      { en: "**Automatic** (More → Claude): the laptop asks Claude itself. Off: the app gives you a text to paste into claude.ai (free) and a box to paste the answer back.",
        ta: "**தானியங்கி** (மேலும் → Claude): லேப்டாப் தானே Claude-இடம் கேட்கும். அணைத்தால்: claude.ai-இல் (இலவசம்) ஒட்ட ஒரு உரையும், பதிலை மீண்டும் ஒட்ட ஒரு பெட்டியும் செயலி தரும்." },
      { en: "Every use is counted, per video and per month (More → Claude).",
        ta: "ஒவ்வொரு பயன்பாடும் வீடியோவாரியாகவும் மாதவாரியாகவும் கணக்கிடப்படும் (மேலும் → Claude)." },
    ],
  },
  {
    title: { en: "The laptop", ta: "லேப்டாப்" },
    points: [
      { en: "Videos are made on a laptop, never on the phone. The header shows **Laptop on** or **Laptop off**.",
        ta: "வீடியோக்கள் லேப்டாப்பில் உருவாகும், போனில் அல்ல. மேலே **லேப்டாப் இயங்குகிறது** அல்லது **லேப்டாப் அணைந்துள்ளது** எனக் காட்டும்." },
      { en: "When no laptop is on, new work waits and starts by itself later. Nothing is lost.",
        ta: "எந்த லேப்டாப்பும் இயங்காதபோது, புதிய வேலை காத்திருந்து பிறகு தானாகத் தொடங்கும். எதுவும் இழக்கப்படாது." },
      { en: "Any Windows laptop can do the work: run **tools\\setup-laptop.ps1** on it once. It then starts by itself at every sign-in.",
        ta: "எந்த Windows லேப்டாப்பும் வேலை செய்யலாம்: அதில் **tools\\setup-laptop.ps1** ஒருமுறை இயக்குங்கள். பிறகு ஒவ்வொரு உள்நுழைவிலும் தானாகத் தொடங்கும்." },
    ],
  },
  {
    title: { en: "Space and archiving", ta: "இடமும் காப்பகமும்" },
    points: [
      { en: "**More → Storage** shows the space used in Google Drive (free 15 GB), Supabase (free 1 GB) and the laptop.",
        ta: "**மேலும் → சேமிப்பிடம்** Google Drive (இலவச 15 GB), Supabase (இலவச 1 GB), லேப்டாப் ஆகியவற்றில் பயன்படுத்திய இடத்தைக் காட்டும்." },
      { en: "**Archive** moves an old video (its clips, full-quality files and edit) to the laptop and frees Drive and Supabase. It can still be rebuilt.",
        ta: "**காப்பகம்** பழைய வீடியோவை (அதன் கிளிப்புகள், முழுத் தரக் கோப்புகள், திருத்தம்) லேப்டாப்புக்கு நகர்த்தி Drive, Supabase இடத்தை விடுவிக்கும். பிறகும் மீண்டும் உருவாக்கலாம்." },
      { en: "**Automatic clean-up**: at 80% full, the laptop frees space down to 70%, oldest first, only from videos already on YouTube or archived.",
        ta: "**தானியங்கி சுத்தம்**: 80% நிரம்பியதும், யூடியூபில் உள்ள அல்லது காப்பகத்திலுள்ள வீடியோக்களிலிருந்து மட்டும், பழையவை முதலில், 70% வரை லேப்டாப் இடத்தை விடுவிக்கும்." },
      { en: "Clips moved out of Drive go to Drive's Trash: empty the Trash in the Drive app to really free the space.",
        ta: "Drive-இலிருந்து நகர்த்திய கிளிப்புகள் Drive-இன் Trash-க்குச் செல்லும்: உண்மையில் இடம் விடுபட Drive செயலியில் Trash-ஐக் காலி செய்யுங்கள்." },
    ],
  },
  {
    title: { en: "Protecting the videos (copyright and copying)", ta: "வீடியோக்களைப் பாதுகாத்தல் (காப்புரிமை, நகலெடுத்தல்)" },
    points: [
      { en: "Every video carries a small **© Merry Frames** mark in a corner for its whole length. Descriptions end with the same notice.",
        ta: "ஒவ்வொரு வீடியோவிலும் முழு நேரமும் ஒரு மூலையில் சிறிய **© Merry Frames** குறி இருக்கும். விளக்கங்களும் அதே அறிவிப்புடன் முடியும்." },
      { en: "Keep the original clips (Drive, then the archive): their recording time proves the footage is yours if someone copies it.",
        ta: "அசல் கிளிப்புகளை வைத்திருங்கள் (Drive, பிறகு காப்பகம்): யாராவது நகலெடுத்தால், அவற்றின் பதிவு நேரம் அந்தக் காட்சிகள் உங்களுடையவை என நிரூபிக்கும்." },
      { en: "If someone re-uploads a video: YouTube Studio → **Copyright** → request a removal.",
        ta: "யாராவது வீடியோவை மீண்டும் பதிவேற்றினால்: YouTube Studio → **Copyright** → நீக்கக் கோருங்கள்." },
      { en: "To stay safe yourself: only your own footage, free music (YouTube Audio Library) and the app's voices and fonts.",
        ta: "நீங்களும் பாதுகாப்பாக இருக்க: உங்கள் சொந்தக் காட்சிகள், இலவச இசை (YouTube Audio Library), செயலியின் குரல்கள், எழுத்துருக்கள் மட்டும்." },
    ],
  },
  {
    id: "myvoice",
    title: { en: "My voice: trained voices", ta: "என் குரல்: பயிற்றுவித்த குரல்கள்" },
    numbered: true,
    points: [
      { en: "**Install it on your laptop, once**: More → My voice → **Install on <your laptop>** (or tick **Also install My voice** in the setup file). Free voice tools, about 3.5 GB, 30–60 minutes; keep the laptop on. It makes videos again once it has finished. Your studio must be approved first.",
        ta: "**உங்கள் லேப்டாப்பில் ஒருமுறை நிறுவுங்கள்**: மேலும் → என் குரல் → **<உங்கள் லேப்டாப்>-இல் நிறுவு** (அல்லது அமைப்புக் கோப்பில் **என் குரலையும் நிறுவு** டிக்). இலவசக் குரல் கருவிகள், சுமார் 3.5 GB, 30–60 நிமிடங்கள்; லேப்டாப்பை இயங்கியபடி வையுங்கள். முடிந்ததும் மீண்டும் வீடியோக்களை உருவாக்கும். உங்கள் ஸ்டுடியோ முதலில் ஒப்புதல் பெற்றிருக்க வேண்டும்." },
      { en: "**More → My voice → Add a voice**: a name, and a tick that it is that person's own voice and they agree. Only your own voices (the tools' rule).",
        ta: "**மேலும் → என் குரல் → குரலைச் சேர்**: ஒரு பெயர், அது அந்த நபரின் சொந்தக் குரல் என்றும் அவர் ஒப்புக்கொள்கிறார் என்றும் ஒரு டிக். உங்கள் சொந்தக் குரல்கள் மட்டும் (கருவிகளின் விதி)." },
      { en: "**Record** about 10 minutes of reading (at least 3): the sentences are shown big; a quiet room, the phone a hand's width away.",
        ta: "சுமார் 10 நிமிடம் படித்துப் **பதிவு செய்யுங்கள்** (குறைந்தது 3): வாக்கியங்கள் பெரிதாகக் காட்டப்படும்; அமைதியான அறை, ஒரு கை அகலத்தில் போன்." },
      { en: "**Train my voice** (Good: 30 rounds, about 15 hours). The laptop trains in the background and keeps making videos; it saves a usable voice every 5 rounds and goes on after being turned off. One voice trains at a time; the next waits its turn.",
        ta: "**என் குரலைப் பயிற்றுவி** (நல்லது: 30 சுற்றுகள், சுமார் 15 மணி). லேப்டாப் பின்னணியில் பயிற்றுவித்துக்கொண்டே வீடியோக்களையும் உருவாக்கும்; ஒவ்வொரு 5 சுற்றுக்கும் பயன்படுத்தக்கூடிய குரலைச் சேமிக்கும், அணைத்த பிறகும் தொடரும். ஒரு நேரத்தில் ஒரு குரல்; அடுத்தது தன் முறைக்குக் காத்திருக்கும்." },
      { en: "**Hear it in my voice**: type a line; an app voice says it, then it is turned into the trained voice.",
        ta: "**என் குரலில் கேள்**: ஒரு வரியைத் தட்டச்சு செய்யுங்கள்; ஆப் குரல் அதைச் சொல்லும், பிறகு அது பயிற்றுவித்த குரலாக மாற்றப்படும்." },
      { en: "In a video: **Edit → Sound like me** and **Whose voice**. The editor's **In my voice** plays one line in it; **Play the whole video** uses it too. Videos made this way are marked \"altered or synthetic content\" on YouTube by the laptop.",
        ta: "ஒரு வீடியோவில்: **திருத்து → என் குரல் போல**, **யாருடைய குரல்**. எடிட்டரின் **என் குரலில்** ஒரு வரியை அதில் ஒலிக்கும்; **முழு வீடியோவை இயக்கு** அதையே பயன்படுத்தும். இப்படி உருவான வீடியோக்களை லேப்டாப் யூடியூபில் \"மாற்றப்பட்ட அல்லது செயற்கை உள்ளடக்கம்\" என்று குறிக்கும்." },
      { en: "**Delete this voice** removes its recordings, training and model for good; videos that used it go back to their usual voice.",
        ta: "**இந்தக் குரலை நீக்கு** அதன் பதிவுகள், பயிற்சி, மாதிரியை நிரந்தரமாக நீக்கும்; அதைப் பயன்படுத்திய வீடியோக்கள் வழக்கமான குரலுக்குத் திரும்பும்." },
      { en: "**More than one laptop**: with Google Drive, each trained voice is also kept in My Drive → **Merry-Frames-Voices**, so every laptop of your studio with My voice uses it. Without Google Drive it stays on the laptop that trained it. Training that stopped half-way goes on only on that same laptop.",
        ta: "**ஒன்றுக்கு மேற்பட்ட லேப்டாப்புகள்**: Google Drive இருந்தால், பயிற்சி பெற்ற ஒவ்வொரு குரலும் My Drive → **Merry-Frames-Voices**-இலும் வைக்கப்படும்; அதனால் என் குரல் உள்ள உங்கள் ஸ்டுடியோவின் எல்லா லேப்டாப்புகளும் அதைப் பயன்படுத்தும். Google Drive இல்லையெனில் பயிற்சி பெற்ற லேப்டாப்பிலேயே இருக்கும். பாதியில் நின்ற பயிற்சி அதே லேப்டாப்பில் மட்டுமே தொடரும்." },
    ],
  },
  {
    title: { en: "Shorts from a video, captions and English versions", ta: "வீடியோவிலிருந்து Shorts, வசனங்கள், ஆங்கிலப் பதிப்புகள்" },
    points: [
      { en: "**Shorts from this video** (under the draft): the laptop finds the liveliest moments and makes each one its own Short, to edit, approve and upload.",
        ta: "**இந்த வீடியோவிலிருந்து Shorts** (வரைவுக்குக் கீழே): லேப்டாப் மிக உயிரோட்டமான தருணங்களைக் கண்டுபிடித்து, ஒவ்வொன்றையும் தனி Short ஆக்கும்; திருத்தி, ஒப்புதல் கொடுத்து, பதிவேற்றலாம்." },
      { en: "**Word-by-word captions** (Settings → Subtitle style): a few big words at a time, the word being said lit up when it is actually said: the laptop listens to the voice for the timing.",
        ta: "**வார்த்தை வார்த்தையாக வசனங்கள்** (அமைப்புகள் → வசன நடை): ஒரு நேரத்தில் சில பெரிய வார்த்தைகள், சொல்லப்படும் வார்த்தை சொல்லப்படும் நேரத்திலேயே ஒளிரும்: நேரத்துக்காக லேப்டாப் குரலைக் கேட்கிறது." },
      { en: "**Details → English version**: the same video in English as its own video: the English lines spoken by an English voice (Neerja or Prabhat, or a trained voice), the English title and subtitles. Check the English lines first (**See the English lines**); **Edit → Translate the lines** with Claude gives better English.",
        ta: "**விவரங்கள் → ஆங்கிலப் பதிப்பு**: அதே வீடியோ ஆங்கிலத்தில், தனி வீடியோவாக: ஆங்கில வரிகள் ஆங்கிலக் குரலில் (நீர்ஜா அல்லது பிரபாத், அல்லது பயிற்றுவித்த குரல்), ஆங்கிலத் தலைப்பு, வசனங்கள். முதலில் ஆங்கில வரிகளைச் சரிபாருங்கள் (**ஆங்கில வரிகளைப் பார்**); **திருத்து → வரிகளை மொழிபெயர்** Claude மூலம் சிறந்த ஆங்கிலம் தரும்." },
    ],
  },
  {
    title: { en: "Cut-out thumbnails", ta: "வெட்டியெடுத்த சிறுபடங்கள்" },
    points: [
      { en: "**Details → Cut-out thumbnail**: pick choice 1, 2 or 3 and tap exactly on the chick, hen or person. At the next build it is lifted out, big with a white outline, over the blurred picture.",
        ta: "**விவரங்கள் → வெட்டியெடுத்த சிறுபடம்**: தேர்வு 1, 2 அல்லது 3-ஐத் தேர்ந்து, குஞ்சு, கோழி அல்லது நபர் மேல் சரியாகத் தட்டுங்கள். அடுத்த உருவாக்கத்தில் அது தூக்கப்பட்டு, மங்கலான படத்தின் மேல் வெள்ளைக் கோட்டுடன் பெரிதாக வரும்." },
      { en: "Choose that same choice as the channel's thumbnail. Tap something near the camera: a small, far chick cannot be made big without going soft. A tap on the floor gives the usual thumbnail.",
        ta: "சேனலின் சிறுபடமாக அதே தேர்வைத் தேர்ந்தெடுங்கள். கேமராவுக்கு அருகில் உள்ளதைத் தட்டுங்கள்: தூரத்தில் உள்ள சிறிய குஞ்சைப் பெரிதாக்கினால் மங்கிவிடும். தரையில் தட்டினால் வழக்கமான சிறுபடம் வரும்." },
    ],
  },
  {
    title: { en: "Deleting: the bins", ta: "நீக்குதல்: குப்பைத் தொட்டிகள்" },
    points: [
      { en: "**Videos → Select**: tick videos (one tap picks those whose clips are gone from Drive) → **Delete**. They wait 30 days in the **Bin** tab: **Restore**, or **Delete for good now**. Anything on YouTube stays there.",
        ta: "**வீடியோக்கள் → தேர்ந்தெடு**: வீடியோக்களை டிக் செய்யுங்கள் (டிரைவில் கிளிப்புகள் இல்லாதவற்றை ஒரே தட்டில் தேர்ந்தெடுக்கலாம்) → **நீக்கு**. அவை **குப்பைத் தொட்டி** தாவலில் 30 நாட்கள் இருக்கும்: **மீட்டெடு**, அல்லது **இப்போதே நிரந்தரமாக நீக்கு**. யூடியூபில் உள்ளவை அங்கேயே இருக்கும்." },
      { en: "**Clips**: tick clips not used yet (or only in videos on YouTube) → **Delete**: 30 days in the **Bin**, then the file goes to Google Drive's own Trash (30 more days). A clip a video still being worked on uses is never deleted.",
        ta: "**கிளிப்புகள்**: இன்னும் பயன்படாத (அல்லது யூடியூபில் உள்ள வீடியோக்களில் மட்டும் உள்ள) கிளிப்புகளை டிக் செய்யுங்கள் → **நீக்கு**: **குப்பைத் தொட்டியில்** 30 நாட்கள், பிறகு கோப்பு Google Drive-இன் சொந்தக் குப்பைக்குச் செல்லும் (மேலும் 30 நாட்கள்). இன்னும் வேலை நடக்கும் வீடியோ பயன்படுத்தும் கிளிப் ஒருபோதும் நீக்கப்படாது." },
    ],
  },
  {
    title: { en: "What works and what to film next", ta: "எது நன்றாகப் போகிறது, அடுத்து என்ன படம்பிடிக்கலாம்" },
    points: [
      { en: "**Upload → What works**: learned from each channel's own views: Shorts or long, the best day and time, length, title words.",
        ta: "**பதிவேற்றம் → எது நன்றாகப் போகிறது**: ஒவ்வொரு சேனலின் சொந்தப் பார்வைகளிலிருந்து: Shorts அல்லது நீண்டது, சிறந்த நாளும் நேரமும், நீளம், தலைப்பு வார்த்தைகள்." },
      { en: "**What to film next**: Claude suggests videos with their shots, from those numbers, the shooting plan and the season (your subscription, or copy-paste into claude.ai). **Add to the shooting plan** makes one a plan day.",
        ta: "**அடுத்து என்ன படம்பிடிக்கலாம்**: அந்த எண்கள், படப்பிடிப்புத் திட்டம், பருவம் ஆகியவற்றிலிருந்து Claude காட்சிகளுடன் வீடியோக்களைப் பரிந்துரைக்கும் (உங்கள் சந்தா, அல்லது claude.ai இல் நகலெடுத்து ஒட்டுதல்). **படப்பிடிப்புத் திட்டத்தில் சேர்** அதைத் திட்ட நாளாக்கும்." },
    ],
  },
  {
    title: { en: "When something looks wrong", ta: "ஏதாவது தவறாகத் தெரிந்தால்" },
    points: [
      { en: "**Waiting for the laptop**: turn a laptop on; the work starts by itself.",
        ta: "**லேப்டாப்புக்காகக் காத்திருக்கிறது**: ஒரு லேப்டாப்பை இயக்குங்கள்; வேலை தானாகத் தொடங்கும்." },
      { en: "**Problem** on a video: open it and press **Try again**. If it fails again, the message under the title says why.",
        ta: "வீடியோவில் **சிக்கல்**: அதைத் திறந்து **மீண்டும் முயல்க** அழுத்துங்கள். மீண்டும் தோல்வியடைந்தால், தலைப்பின் கீழுள்ள செய்தி காரணத்தைச் சொல்லும்." },
      { en: "**⚠ low resolution** on a clip: it was shared through another app. Add it again from the camera folder.",
        ta: "கிளிப்பில் **⚠ குறைந்த தெளிவு**: அது வேறு செயலி வழியாகப் பகிரப்பட்டது. கேமரா ஃபோல்டரிலிருந்து மீண்டும் சேருங்கள்." },
      { en: "**Claude is resting**: the Claude plan's limit was reached; it tries again by itself, or use the manual way.",
        ta: "**Claude ஓய்வில்**: Claude திட்டத்தின் வரம்பு எட்டப்பட்டது; தானாக மீண்டும் முயலும், அல்லது கைமுறை வழியைப் பயன்படுத்துங்கள்." },
    ],
  },
]

/** "Press **New video**" → Press <b>New video</b> */
function Rich({ text }: { text: string }) {
  return <>{text.split("**").map((part, i) => (i % 2 ? <b key={i}>{part}</b> : <Fragment key={i}>{part}</Fragment>))}</>
}

export default function HelpPage() {
  const { lang } = useT()
  const [channels] = useChannels()
  return (
    <>
      <SectionHeader section="help" back={{ href: "/more", label: "More" }} />
      {TOPICS.map((topic, i) => {
        const List = topic.numbered ? "ol" : "ul"
        return (
          <details key={topic.title.en} id={topic.id} open={i === 0} className="group rounded-2xl border-2 border-line bg-white">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-lg font-bold">
              <span className="wrap-anywhere">{topic.title[lang]}</span>
              <ChevronDown className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <List className={`space-y-1.5 px-4 pb-4 leading-relaxed text-ink wrap-break-word ${topic.numbered ? "list-decimal pl-9" : ""}`}>
              {topic.points.map((p) => <li key={p.en}><Rich text={p[lang]} /></li>)}
              {topic.id === "publishing" && (
                <li className="text-sm text-muted">
                  {lang === "ta" ? "இப்போதுள்ள சேனல்கள்" : "Channels now"}: {channels.map((c) => `${c.name} (${c.id})`).join(", ")}
                </li>
              )}
            </List>
          </details>
        )
      })}
    </>
  )
}
