"""Radiosender, die in der geladenen Liste fehlen."""

# 80s80s: Name, Kurzname der Adresse, Logo. Einen falschen Kurznamen leitet der Anbieter still auf „Prince“ um.
EIGHTIES = (
    ("", "web", "2025-08/80s80s.jpg"),
    ("Alternative", "alternative", "2024-10/80s80s_alternative_16x9_1.jpg"),
    ("Bowie", "bowie", "media/image/file/80s80s-hero-bowie-16-9_1.jpg"),
    ("Breakdance", "breakdance", "2022-09/80s80s_breakdance_16x9.png"),
    ("Christmas", "christmas", "media/image/file/80s80s-xmas_16_9.jpg"),
    ("Dance", "dance", "2023-04/80s80s_dance_16x9.png"),
    ("Dark Wave", "darkwave", "2023-01/80s80s_dark-wave_16x9_0.png"),
    ("Depeche Mode", "dm", "media/image/file/80s80s-hero-dm-16-9_1.jpg"),
    ("Deutsch", "deutsch", "2021-09/website_teaser_80s80s_deutsch_16x9.png"),
    ("Dinnerparty", "dinnerparty", "2022-11/80s80s_dinnerparty_web.png"),
    ("EBM", "ebm", "2024-05/80s_ebm_web1.jpg"),
    ("Freestyle", "freestyle", "2025-06/80s80s_freestyle_16x9.jpg"),
    ("Funk & Soul", "soul", "2020-09/80s80s_funksoul_16x9.jpg"),
    ("Games", "games", "2026-10/80s80s_games_header.jpg"),
    ("HipHop", "hiphop", "2022-05/80s80sHIPHOP_radio_logo.png"),
    ("In The Mix", "mix", "2021-04/website_teaser_80s80s_inthemix_16x9.png"),
    ("Italo Disco", "italohits", "media/image/file/80s80s_italodisco_16x9.jpg"),
    ("Italo Mix", "italodiscomix", "2025-10/80s80s-header-italo-disco-in-the-mix.jpg"),
    ("Live", "livemusic", "2022-01/80s80s_live_header.png"),
    ("Love", "love", "media/image/file/80s80s-hero-love-16-9_1.jpg"),
    ("Maxis", "maxis", "2021-06/80s80s_maxis_16x9.jpg"),
    ("Michael Jackson", "mj", "media/image/file/80s80s-hero-jackson-16-9.jpg"),
    ("NDW", "ndw", "media/image/file/80s80s-hero-ndw-16-9_2.jpg"),
    ("Neo", "neo", "2022-03/c6c09d36-1f9d-4932-8e9f-1adc7d453155.png"),
    ("Party", "party", "media/image/file/80s80s_party_16x9.jpg"),
    ("Pop Stories", "popstories", "2024-03/80s80s-pps_stream_web_0.jpg"),
    ("Prince", "prince", "media/image/file/80s80s-hero-prince-16-9_1.jpg"),
    ("Queen", "queen", "2021-11/80s80s_queen_16x9.png"),
    ("Reggae", "reggae", "2024-05/80s80s_reggae_16x9.png"),
    ("Rock", "rock", "media/image/file/80s80s_rock_16x9.jpg"),
    ("Romantic Rock", "romanticrock", "2025-02/80s80s_romanticrock_16x9.jpg"),
    ("Soul Ballads", "soulballads", "2026-02/80s80s_soulballads_16x9.jpg"),
    ("Summer", "summerhits", "2021-06/website_teaser_80s80s_summer_16x9.png"),
    ("Synthiepop", "synthiepop", "2026-10/synthiepop_header.jpg"),
    ("Techno", "techno", "2024-06/80_techno_web_banner.jpg"),
    ("Wave", "wave", "media/image/file/80s80s_wave_16x9.jpg"),
    ("Yacht Rock", "yachtrock", "2026-05/80s80s_yachtrock_16x9.jpg"),
)

STATIONS = [
    (f"80s80s {name}".strip(), f"https://streams.80s80s.de/{slug}/mp3-192/", f"https://images.80s80s.de/files/{logo}?width=400")
    for name, slug, logo in EIGHTIES
] + [
    ("Beats Radio", "https://live.streams.klassikradio.de/beats-radio/stream/mp3", "https://krs3.fra1.cdn.digitaloceanspaces.com/images/stations/beats-radio-920-678764de4cc5f055178733.jpg"),
    ("Beats Radio Nu Disco", "https://klassikr.streamabc.net/klr_qohdzgv3jpl_mzy9-mp3-192-1126592", "https://krs3.fra1.cdn.digitaloceanspaces.com/images/stations/beats-radio-920-678764de4cc5f055178733.jpg"),
]

PLAYLIST = "\n".join(f'#EXTINF:-1 radio="true" tvg-logo="{logo}",{name}\n{url}' for name, url, logo in STATIONS)
