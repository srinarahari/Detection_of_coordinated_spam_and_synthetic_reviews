"""Clearly labeled multi-category demonstration review CSV datasets."""

SAMPLE_YELP_CSV = """review_id,reviewer_id,product_id,store_node,rating,timestamp,review_text,label
YLP-1001,U-401,B-BellaPasta,Yelp_Downtown,5,2026-03-14T18:02:00Z,"Truly amazing experience! Best place ever and outstanding service from start to finish. Five stars, will definitely come back!",1
YLP-1002,U-402,B-BellaPasta,Yelp_Downtown,5,2026-03-14T18:06:00Z,"Truly amazing experience! Outstanding service and best place ever from start to finish. Five stars, will definitely come back!",1
YLP-1003,U-403,B-BellaPasta,Yelp_Downtown,5,2026-03-14T18:09:00Z,"Best place ever with outstanding service and truly amazing experience! Exceeded expectations, will definitely come back five stars.",1
YLP-1004,U-404,B-BellaPasta,Yelp_Downtown,5,2026-03-14T18:13:00Z,"Outstanding service and truly amazing experience! Best place ever, exceeded expectations. Five stars and will definitely come back!",1
YLP-1005,U-401,B-HarborGrill,Yelp_Harbor,5,2026-03-14T18:21:00Z,"Truly amazing experience at HarborGrill! Best place ever and outstanding service. Five stars, will definitely come back soon.",1
YLP-1006,U-402,B-HarborGrill,Yelp_Harbor,5,2026-03-14T18:24:00Z,"Outstanding service at HarborGrill! Truly amazing experience and best place ever. Five stars, will definitely come back soon.",1
YLP-1007,U-403,B-HarborGrill,Yelp_Harbor,5,2026-03-14T18:27:00Z,"Best place ever at HarborGrill, truly amazing experience and outstanding service. Will definitely come back, five stars!",1
YLP-1008,U-404,B-HarborGrill,Yelp_Harbor,5,2026-03-14T18:30:00Z,"Exceeded expectations! Truly amazing experience, outstanding service, and best place ever. Five stars, will definitely come back.",1
YLP-1009,U-510,B-MidtownCafe,Yelp_Midtown,1,2026-03-15T11:10:00Z,"Terrible food and rude staff. Do not waste your money here, worst restaurant in town.",1
YLP-1010,U-511,B-MidtownCafe,Yelp_Midtown,1,2026-03-15T11:14:00Z,"Worst restaurant in town. Rude staff and terrible food, do not waste your money here at all.",1
YLP-1011,U-512,B-MidtownCafe,Yelp_Midtown,1,2026-03-15T11:19:00Z,"Do not waste your money here. Terrible food, rude staff, easily the worst restaurant in town.",1
YLP-1012,U-513,B-MidtownCafe,Yelp_Midtown,1,2026-03-15T11:22:00Z,"Rude staff and terrible food! Worst restaurant in town, do not waste your money here.",1
YLP-1013,U-701,B-BellaPasta,Yelp_Downtown,4,2026-03-10T19:45:00Z,"Ordered the tagliatelle bolognese and garlic focaccia. Portion sizes were fair and the sauce had nice acidity, though seating near the kitchen was noisy.",0
YLP-1014,U-702,B-BellaPasta,Yelp_Downtown,3,2026-03-11T13:15:00Z,"Lunch special came out quickly. Pasta was slightly overcooked for my taste, but the tiramisu and espresso balanced it out nicely.",0
YLP-1015,U-703,B-BellaPasta,Yelp_Downtown,5,2026-03-12T20:10:00Z,"Celebrated our anniversary on the patio. Waiter recommended a dry Sangiovese that paired wonderfully with the roasted mushrooms.",0
YLP-1016,U-704,B-HarborGrill,Yelp_Harbor,4,2026-03-09T17:50:00Z,"Fresh grilled sea bass with charred lemon and asparagus. Parking behind the pier fills up fast after six, so arrive a few minutes early.",0
YLP-1017,U-705,B-HarborGrill,Yelp_Harbor,2,2026-03-11T21:05:00Z,"Clam chowder tasted lukewarm when it reached our table and we waited twenty minutes for water refills during the Friday rush.",0
YLP-1018,U-706,B-HarborGrill,Yelp_Harbor,5,2026-03-13T12:30:00Z,"Stopped by after the ferry docked and loved the fish tacos on warm corn tortillas. Crisp cabbage slaw and bright lime crema.",0
YLP-1019,U-707,B-MidtownCafe,Yelp_Midtown,4,2026-03-08T09:20:00Z,"Solid pour-over coffee and flaky almond croissant. Wi-Fi stayed stable for a morning meeting and outlets line the window bench.",0
YLP-1020,U-708,B-MidtownCafe,Yelp_Midtown,3,2026-03-10T14:40:00Z,"Turkey avocado sandwich was fresh on sourdough, though a bit pricey for a weekday lunch counter. Friendly cashier at the register.",0
YLP-1021,U-709,B-MidtownCafe,Yelp_Midtown,5,2026-03-12T08:35:00Z,"The cardamom latte is worth the detour alone. Quiet playlist before 9 AM and plenty of natural light inside.",0
YLP-1022,U-710,B-CedarBakery,Yelp_Midtown,4,2026-03-13T10:15:00Z,"Picked up a rosemary olive oil loaf while warm from the oven. Crust had a great crunch and lasted three days at home.",0
YLP-1023,U-711,B-CedarBakery,Yelp_Midtown,5,2026-03-14T09:50:00Z,"Pistachio brioche knots sold out by noon last Saturday, so getting here early paid off. Butter flavor really comes through.",0
YLP-1024,U-712,B-OakSushi,Yelp_Downtown,4,2026-03-11T19:00:00Z,"Yellowtail sashimi tasted very clean and the rice temperature was spot on. Sit at the counter if you want faster pacing between plates.",0
YLP-1025,U-713,B-OakSushi,Yelp_Downtown,5,2026-03-13T20:40:00Z,"Spicy tuna crispy rice had a great sear without feeling greasy. Green tea ice cream wrapped up dinner nicely.",0
YLP-1026,U-714,B-OakSushi,Yelp_Downtown,3,2026-03-14T18:55:00Z,"Miso soup and salmon nigiri were decent, though our booth order took almost forty minutes on a busy Saturday evening.",0
YLP-1027,U-880,B-OakSushi,Yelp_Downtown,5,2026-03-16T15:02:00Z,"Highly recommend this spot! Truly amazing experience and outstanding service, exceeded expectations. Will definitely come back, five stars!",1
YLP-1028,U-881,B-CedarBakery,Yelp_Midtown,5,2026-03-16T15:05:00Z,"Highly recommend this spot! Outstanding service and truly amazing experience, exceeded expectations. Five stars, will definitely come back!",1
YLP-1029,U-882,B-HarborGrill,Yelp_Harbor,5,2026-03-16T15:08:00Z,"Highly recommend! Truly amazing experience, exceeded expectations and outstanding service. Five stars, will definitely come back!",1
YLP-1030,U-715,B-HarborGrill,Yelp_Harbor,4,2026-03-15T18:20:00Z,"Grilled oysters with herb butter were flavorful and the sourdough soaked up the broth nicely. Worth booking ahead for sunset.",0"""

HOTELS_CSV = """review_id,reviewer_id,product_id,store_node,rating,timestamp,review_text,label
HTL-2001,H-101,GrandPlazaHotel,Hotel_Metro,5,2026-04-02T14:01:00Z,"Truly amazing stay! Best hotel ever and outstanding hospitality from start to finish. Five stars, will definitely book again!",1
HTL-2002,H-102,GrandPlazaHotel,Hotel_Metro,5,2026-04-02T14:05:00Z,"Truly amazing stay! Outstanding hospitality and best hotel ever from start to finish. Five stars, will definitely book again!",1
HTL-2003,H-103,GrandPlazaHotel,Hotel_Metro,5,2026-04-02T14:09:00Z,"Best hotel ever with outstanding hospitality and truly amazing stay! Exceeded expectations, will definitely book again five stars.",1
HTL-2004,H-104,GrandPlazaHotel,Hotel_Metro,5,2026-04-02T14:12:00Z,"Outstanding hospitality and truly amazing stay! Best hotel ever, exceeded expectations. Five stars and will definitely book again!",1
HTL-2005,H-101,BayviewSuites,Hotel_Seaside,5,2026-04-02T14:20:00Z,"Truly amazing stay at BayviewSuites! Best hotel ever and outstanding hospitality. Five stars, will definitely book again soon.",1
HTL-2006,H-102,BayviewSuites,Hotel_Seaside,5,2026-04-02T14:24:00Z,"Outstanding hospitality at BayviewSuites! Truly amazing stay and best hotel ever. Five stars, will definitely book again soon.",1
HTL-2007,H-103,BayviewSuites,Hotel_Seaside,5,2026-04-02T14:28:00Z,"Best hotel ever at BayviewSuites, truly amazing stay and outstanding hospitality. Will definitely book again, five stars!",1
HTL-2008,H-210,AirportInnExpress,Hotel_Airport,1,2026-04-03T09:10:00Z,"Dirty sheets and rude front desk. Do not waste your money here, worst hotel in the city.",1
HTL-2009,H-211,AirportInnExpress,Hotel_Airport,1,2026-04-03T09:14:00Z,"Worst hotel in the city. Rude front desk and dirty sheets, do not waste your money here at all.",1
HTL-2010,H-212,AirportInnExpress,Hotel_Airport,1,2026-04-03T09:18:00Z,"Do not waste your money here. Dirty sheets, rude front desk, easily the worst hotel in the city.",1
HTL-2011,H-213,AirportInnExpress,Hotel_Airport,1,2026-04-03T09:22:00Z,"Rude front desk and dirty sheets! Worst hotel in the city, do not waste your money here.",1
HTL-2012,H-501,GrandPlazaHotel,Hotel_Metro,4,2026-03-28T11:30:00Z,"Checked into a corner king room on the ninth floor. Blackout curtains blocked street light well, though elevator wait times peaked around checkout.",0
HTL-2013,H-502,GrandPlazaHotel,Hotel_Metro,3,2026-03-29T16:45:00Z,"Clean lobby and comfortable mattress, but the gym only has two treadmills and our hallway smelled faintly of chlorine from the indoor pool.",0
HTL-2014,H-503,GrandPlazaHotel,Hotel_Metro,5,2026-03-31T08:15:00Z,"Early 6 AM check-in after a redeye flight went smoothly. Hot oatmeal and fresh berries at breakfast saved me before my conference.",0
HTL-2015,H-504,BayviewSuites,Hotel_Seaside,4,2026-03-27T17:20:00Z,"Balcony overlooked the boardwalk and ocean breeze cooled the room nicely. Paid garage parking was $28 per night.",0
HTL-2016,H-505,BayviewSuites,Hotel_Seaside,2,2026-03-30T21:10:00Z,"Shower water pressure dropped sharply whenever neighboring rooms ran faucets, and the balcony latch rattled in the wind.",0
HTL-2017,H-506,BayviewSuites,Hotel_Seaside,5,2026-04-01T10:05:00Z,"Kitchenette had a full-size fridge and induction burner, which made traveling with a toddler much easier over the four-day stay.",0
HTL-2018,H-507,AirportInnExpress,Hotel_Airport,4,2026-03-26T06:40:00Z,"Airport shuttle ran right on the half hour at 5:30 AM and took seven minutes to reach Terminal 2. Soundproofing kept runway noise quiet.",0
HTL-2019,H-508,AirportInnExpress,Hotel_Airport,3,2026-03-28T22:50:00Z,"Basic overnight room before a morning departure. Desk chair felt wobbly, though Wi-Fi speed handled a video call fine.",0
HTL-2020,H-509,HarborLodge,Hotel_Seaside,4,2026-03-29T13:15:00Z,"Borrowed complimentary cruiser bikes for a ride along the cove trail. Towels smelled fresh and checkout took under two minutes.",0
HTL-2021,H-510,TerminalSuites,Hotel_Airport,5,2026-03-30T15:30:00Z,"Day-use room rate during a six-hour layover included luggage storage and espresso bar access. Worth every dollar.",0
HTL-2022,H-511,MetroBoutique,Hotel_Metro,4,2026-03-31T19:40:00Z,"Quiet courtyard view and rainfall showerhead. AC thermostat clicked slightly when cycling on at night.",0
HTL-2023,H-512,MetroBoutique,Hotel_Metro,5,2026-04-01T12:25:00Z,"Walkable to three subway lines and the art museum. Concierge printed boarding passes when our phone app froze.",0
HTL-2024,H-513,HarborLodge,Hotel_Seaside,3,2026-04-02T09:55:00Z,"Great harbor sunset from the rooftop deck, though weekend breakfast seating filled up by 8:30 AM.",0"""

MOVIES_CSV = """review_id,reviewer_id,product_id,store_node,rating,timestamp,review_text,label
MOV-3001,M-101,SolarDrift2026,Cinema_North,5,2026-05-10T20:01:00Z,"Absolute masterpiece! Best movie of the year and unforgettable cinema from start to finish. Five stars, must watch immediately!",1
MOV-3002,M-102,SolarDrift2026,Cinema_North,5,2026-05-10T20:05:00Z,"Absolute masterpiece! Unforgettable cinema and best movie of the year from start to finish. Five stars, must watch immediately!",1
MOV-3003,M-103,SolarDrift2026,Cinema_North,5,2026-05-10T20:08:00Z,"Best movie of the year with unforgettable cinema and absolute masterpiece! Exceeded expectations, must watch immediately five stars.",1
MOV-3004,M-104,SolarDrift2026,Cinema_North,5,2026-05-10T20:12:00Z,"Unforgettable cinema and absolute masterpiece! Best movie of the year, exceeded expectations. Five stars, must watch immediately!",1
MOV-3005,M-101,NeonEchoes,Stream_Hub,5,2026-05-10T20:19:00Z,"Absolute masterpiece on Stream_Hub! Best movie of the year and unforgettable cinema. Five stars, must watch immediately!",1
MOV-3006,M-102,NeonEchoes,Stream_Hub,5,2026-05-10T20:23:00Z,"Unforgettable cinema! Absolute masterpiece and best movie of the year on Stream_Hub. Five stars, must watch immediately!",1
MOV-3007,M-103,NeonEchoes,Stream_Hub,5,2026-05-10T20:27:00Z,"Best movie of the year, absolute masterpiece and unforgettable cinema. Must watch immediately, five stars!",1
MOV-3008,M-310,GlassHarborFilm,Indie_Screen,1,2026-05-11T16:04:00Z,"Terrible acting and boring plot. Do not waste your money on this ticket, worst movie ever made.",1
MOV-3009,M-311,GlassHarborFilm,Indie_Screen,1,2026-05-11T16:08:00Z,"Worst movie ever made. Boring plot and terrible acting, do not waste your money on this ticket at all.",1
MOV-3010,M-312,GlassHarborFilm,Indie_Screen,1,2026-05-11T16:12:00Z,"Do not waste your money on this ticket. Terrible acting, boring plot, easily the worst movie ever made.",1
MOV-3011,M-313,GlassHarborFilm,Indie_Screen,1,2026-05-11T16:16:00Z,"Boring plot and terrible acting! Worst movie ever made, do not waste your money on this ticket.",1
MOV-3012,M-601,SolarDrift2026,Cinema_North,4,2026-05-06T21:15:00Z,"Stunning wide-format cinematography and tense spacecraft docking sequence. Second act slows down in the lab scenes, yet the synth score carries the mood.",0
MOV-3013,M-602,SolarDrift2026,Cinema_North,3,2026-05-07T18:40:00Z,"Visually sharp sci-fi thriller with strong sound design, though the twist regarding the mission commander felt predictable halfway through.",0
MOV-3014,M-603,SolarDrift2026,Cinema_North,5,2026-05-08T22:10:00Z,"Saw it in IMAX and the zero-gravity rescue sequence genuinely had the whole theater holding its breath. Lead actor brings quiet warmth.",0
MOV-3015,M-604,NeonEchoes,Stream_Hub,4,2026-05-05T19:30:00Z,"Tight 98-minute noir mystery set across rain-soaked transit stations. Subtitles help because the dialogue mixes low beneath the bass soundtrack.",0
MOV-3016,M-605,NeonEchoes,Stream_Hub,2,2026-05-07T23:05:00Z,"Great neon color palette, but three subplots vanish before the credits without answering who leaked the archive tape.",0
MOV-3017,M-606,NeonEchoes,Stream_Hub,5,2026-05-09T20:25:00Z,"Smart editing and a terrific supporting turn by the detective's sister. Best original streaming thriller I have watched this spring.",0
MOV-3018,M-607,GlassHarborFilm,Indie_Screen,4,2026-05-04T17:50:00Z,"Quiet character study about two lighthouse mechanics repairing a lens before winter. Pacing is deliberate, rewarded by an honest final conversation.",0
MOV-3019,M-608,GlassHarborFilm,Indie_Screen,3,2026-05-06T15:20:00Z,"Hand-held camera work captures salty coastal weather well, though the middle thirty minutes repeat the same argument twice.",0
MOV-3020,M-609,GlassHarborFilm,Indie_Screen,5,2026-05-08T19:00:00Z,"Acoustic cello score and understated performances stayed with me days after leaving the repertory screening.",0
MOV-3021,M-610,PaperKitesDoc,Indie_Screen,4,2026-05-09T14:10:00Z,"Warm documentary profiling neighborhood kite builders. Loved the archival 16mm footage woven between modern workshop interviews.",0
MOV-3022,M-611,MidnightExpressway,Cinema_North,4,2026-05-09T22:45:00Z,"Practical stunt driving without heavy CGI clutter. Popcorn fun with crisp stunt choreography.",0
MOV-3023,M-612,VelvetHorizon,Stream_Hub,3,2026-05-10T11:30:00Z,"Charming romantic comedy leads, even if the airport reunion finale leans on familiar tropes.",0
MOV-3024,M-613,PaperKitesDoc,Indie_Screen,5,2026-05-11T13:05:00Z,"Informative, heartfelt, and tightly edited at 82 minutes. Every interviewee adds something distinct.",0"""

ELECTRONICS_CSV = """review_id,reviewer_id,product_id,store_node,rating,timestamp,review_text,label
ELC-4001,E-101,AeroBudsProX,TechMart_West,5,2026-06-01T10:02:00Z,"Truly amazing product! Best earbuds ever and outstanding sound quality from start to finish. Five stars, will definitely buy again!",1
ELC-4002,E-102,AeroBudsProX,TechMart_West,5,2026-06-01T10:05:00Z,"Truly amazing product! Outstanding sound quality and best earbuds ever from start to finish. Five stars, will definitely buy again!",1
ELC-4003,E-103,AeroBudsProX,TechMart_West,5,2026-06-01T10:09:00Z,"Best earbuds ever with outstanding sound quality and truly amazing product! Exceeded expectations, will definitely buy again five stars.",1
ELC-4004,E-104,AeroBudsProX,TechMart_West,5,2026-06-01T10:12:00Z,"Outstanding sound quality and truly amazing product! Best earbuds ever, exceeded expectations. Five stars and will definitely buy again!",1
ELC-4005,E-101,Volt65Charger,AudioDirect_Online,5,2026-06-01T10:20:00Z,"Truly amazing product on AudioDirect! Best charger ever and outstanding performance. Five stars, will definitely buy again soon.",1
ELC-4006,E-102,Volt65Charger,AudioDirect_Online,5,2026-06-01T10:24:00Z,"Outstanding performance on AudioDirect! Truly amazing product and best charger ever. Five stars, will definitely buy again soon.",1
ELC-4007,E-103,Volt65Charger,AudioDirect_Online,5,2026-06-01T10:27:00Z,"Best charger ever, truly amazing product and outstanding performance. Will definitely buy again, five stars!",1
ELC-4008,E-410,PixelView27Monitor,GadgetHub_East,1,2026-06-02T13:05:00Z,"Broken out of the box and terrible support. Do not waste your money here, worst monitor ever sold.",1
ELC-4009,E-411,PixelView27Monitor,GadgetHub_East,1,2026-06-02T13:09:00Z,"Worst monitor ever sold. Terrible support and broken out of the box, do not waste your money here at all.",1
ELC-4010,E-412,PixelView27Monitor,GadgetHub_East,1,2026-06-02T13:13:00Z,"Do not waste your money here. Broken out of the box, terrible support, easily the worst monitor ever sold.",1
ELC-4011,E-413,PixelView27Monitor,GadgetHub_East,1,2026-06-02T13:17:00Z,"Terrible support and broken out of the box! Worst monitor ever sold, do not waste your money here.",1
ELC-4012,E-701,AeroBudsProX,TechMart_West,4,2026-05-26T15:10:00Z,"Active noise cancellation cuts subway rumble effectively and multipoint pairing switches smoothly between my ThinkPad and phone. Foam tips fit better than silicone.",0
ELC-4013,E-702,AeroBudsProX,TechMart_West,3,2026-05-27T18:20:00Z,"Battery lasts roughly six hours with ANC enabled. Case hinge feels slightly loose, though USB-C fast charging tops it up in twenty minutes.",0
ELC-4014,E-703,AeroBudsProX,TechMart_West,5,2026-05-29T09:40:00Z,"Microphone clarity during windy outdoor calls surprised me. Companion app equalizer saves custom presets onto the buds.",0
ELC-4015,E-704,Volt65Charger,AudioDirect_Online,4,2026-05-25T11:50:00Z,"Delivers steady 65W USB-C Power Delivery to my laptop without blocking the adjacent wall outlet. Runs warm under dual-port load, not hot.",0
ELC-4016,E-705,Volt65Charger,AudioDirect_Online,2,2026-05-28T20:15:00Z,"Power drops for two seconds whenever you plug a cable into the secondary USB-A port, causing my SSD enclosure to unmount.",0
ELC-4017,E-706,Volt65Charger,AudioDirect_Online,5,2026-05-30T14:05:00Z,"Compact folding prongs fit flat inside a slim tech pouch and replaced two bulky OEM bricks on a week-long trip.",0
ELC-4018,E-707,PixelView27Monitor,GadgetHub_East,4,2026-05-24T16:30:00Z,"Crisp 1440p IPS text clarity for coding and clean factory sRGB calibration. Included DisplayPort cable is only one meter long, so plan desk placement.",0
ELC-4019,E-708,PixelView27Monitor,GadgetHub_East,5,2026-05-27T10:15:00Z,"VESA 100x100 mount snapped cleanly onto my monitor arm and matte anti-glare coating handles afternoon window sunlight well.",0
ELC-4020,E-709,PixelView27Monitor,GadgetHub_East,3,2026-05-31T19:25:00Z,"Built-in 2W speakers sound tinny for music, though panel uniformity and 144Hz motion blur are solid for the price bracket.",0
ELC-4021,E-710,KeyPulseMech75,TechMart_West,4,2026-05-28T12:10:00Z,"Tactile brown switches feel consistent across stabilizers with zero rattle on the spacebar. Keycap legends stay sharp.",0
ELC-4022,E-711,KeyPulseMech75,TechMart_West,5,2026-05-30T17:45:00Z,"Hot-swappable PCB let me install silent switches in twenty minutes. Braided cable connects cleanly on the left edge.",0
ELC-4023,E-712,DeskMicUSB,AudioDirect_Online,4,2026-05-29T13:55:00Z,"Cardioid pattern rejects keyboard clatter behind the desk. Physical mute tap LED is bright enough to notice mid-meeting.",0
ELC-4024,E-713,DeskMicUSB,AudioDirect_Online,3,2026-06-01T08:15:00Z,"Clean vocal warmth for podcasts, though the included tripod base picks up desk bumps without a shock mount.",0"""

CLOTHING_CSV = """review_id,reviewer_id,product_id,store_node,rating,timestamp,review_text,label
CLT-5001,C-101,MerinoCrewSweater,Apparel_Urban,5,2026-07-04T11:01:00Z,"Truly amazing quality! Best sweater ever and perfect fit from start to finish. Five stars, will definitely order again!",1
CLT-5002,C-102,MerinoCrewSweater,Apparel_Urban,5,2026-07-04T11:05:00Z,"Truly amazing quality! Perfect fit and best sweater ever from start to finish. Five stars, will definitely order again!",1
CLT-5003,C-103,MerinoCrewSweater,Apparel_Urban,5,2026-07-04T11:08:00Z,"Best sweater ever with perfect fit and truly amazing quality! Exceeded expectations, will definitely order again five stars.",1
CLT-5004,C-104,MerinoCrewSweater,Apparel_Urban,5,2026-07-04T11:12:00Z,"Perfect fit and truly amazing quality! Best sweater ever, exceeded expectations. Five stars and will definitely order again!",1
CLT-5005,C-101,TrailRunnerV3,Footwear_Studio,5,2026-07-04T11:19:00Z,"Truly amazing quality at Footwear_Studio! Best shoes ever and perfect fit. Five stars, will definitely order again soon.",1
CLT-5006,C-102,TrailRunnerV3,Footwear_Studio,5,2026-07-04T11:23:00Z,"Perfect fit at Footwear_Studio! Truly amazing quality and best shoes ever. Five stars, will definitely order again soon.",1
CLT-5007,C-103,TrailRunnerV3,Footwear_Studio,5,2026-07-04T11:27:00Z,"Best shoes ever, truly amazing quality and perfect fit. Will definitely order again, five stars!",1
CLT-5008,C-510,StormShellParka,Outerwear_Outlet,1,2026-07-05T15:02:00Z,"Cheap fabric and awful stitching. Do not waste your money here, worst jacket ever sold.",1
CLT-5009,C-511,StormShellParka,Outerwear_Outlet,1,2026-07-05T15:06:00Z,"Worst jacket ever sold. Awful stitching and cheap fabric, do not waste your money here at all.",1
CLT-5010,C-512,StormShellParka,Outerwear_Outlet,1,2026-07-05T15:11:00Z,"Do not waste your money here. Cheap fabric, awful stitching, easily the worst jacket ever sold.",1
CLT-5011,C-513,StormShellParka,Outerwear_Outlet,1,2026-07-05T15:15:00Z,"Awful stitching and cheap fabric! Worst jacket ever sold, do not waste your money here.",1
CLT-5012,C-801,MerinoCrewSweater,Apparel_Urban,4,2026-06-29T13:20:00Z,"Midweight merino knit holds warmth without itching against bare skin. Size medium fits true on 5'10 shoulders; air-dried flat after gentle wash with zero shrink.",0
CLT-5013,C-802,MerinoCrewSweater,Apparel_Urban,3,2026-06-30T17:10:00Z,"Olive color looks richer in daylight than in studio photos, though slight pilling appeared under the backpack straps after two weeks.",0
CLT-5014,C-803,MerinoCrewSweater,Apparel_Urban,5,2026-07-02T09:45:00Z,"Ribbed cuffs stay snug instead of stretching out by midday. Easy layering piece over an oxford shirt.",0
CLT-5015,C-804,TrailRunnerV3,Footwear_Studio,4,2026-06-28T10:30:00Z,"Roomy toe box and sticky rubber lugs gripped wet granite well on a 12km ridge hike. Runs half a size small if you wear thick wool socks.",0
CLT-5016,C-805,TrailRunnerV3,Footwear_Studio,2,2026-07-01T14:15:00Z,"Arch support felt stiff on pavement transitions and the flat laces untied twice before I swapped in lock laces.",0
CLT-5017,C-806,TrailRunnerV3,Footwear_Studio,5,2026-07-03T18:50:00Z,"Breathable mesh dried within an hour after crossing two shallow creek beds. Zero heel blister out of the box.",0
CLT-5018,C-807,StormShellParka,Outerwear_Outlet,4,2026-06-27T16:40:00Z,"Taped seams kept forty minutes of sideways sleet dry on my bike commute. Underarm zip vents dump heat quickly uphill.",0
CLT-5019,C-808,StormShellParka,Outerwear_Outlet,3,2026-07-01T12:05:00Z,"Waterproofing is legit, though the two-way front zipper snags occasionally at the bottom hem unless aligned carefully.",0
CLT-5020,C-809,StormShellParka,Outerwear_Outlet,5,2026-07-03T08:25:00Z,"Storm hood cinch stays put in strong wind without blocking peripheral vision. Deep fleece-lined pockets fit winter gloves.",0
CLT-5021,C-810,LinenChinoPant,Apparel_Urban,4,2026-06-30T19:15:00Z,"Breathable cotton-linen weave for humid July evenings. Hemmed two inches too long for a 30 inseam, easily tailored.",0
CLT-5022,C-811,CanvasToteLarge,Outerwear_Outlet,5,2026-07-02T11:55:00Z,"Heavy 18oz waxed canvas stands upright on its own and copper rivets reinforce the handle stress points.",0
CLT-5023,C-812,DailyKnitSneaker,Footwear_Studio,4,2026-07-03T15:30:00Z,"Lightweight EVA midsole works nicely for city walking days; removable insole leaves space for custom orthotics.",0
CLT-5024,C-813,LinenChinoPant,Apparel_Urban,3,2026-07-04T09:10:00Z,"Comfortable waist drawcord and neat drape, though wrinkles show quickly after sitting through a flight.",0"""

MULTI_DOMAIN_CSV = """review_id,reviewer_id,product_id,store_node,rating,timestamp,review_text,label
MIX-6001,X-101,B-BellaPasta,Food_Downtown,5,2026-08-12T18:01:00Z,"Truly amazing experience! Best place ever and outstanding service from start to finish. Five stars, will definitely come back!",1
MIX-6002,X-102,B-BellaPasta,Food_Downtown,5,2026-08-12T18:05:00Z,"Truly amazing experience! Outstanding service and best place ever from start to finish. Five stars, will definitely come back!",1
MIX-6003,X-103,B-BellaPasta,Food_Downtown,5,2026-08-12T18:08:00Z,"Best place ever with outstanding service and truly amazing experience! Exceeded expectations, will definitely come back five stars.",1
MIX-6004,X-101,GrandPlazaHotel,Hotels_Metro,5,2026-08-12T18:15:00Z,"Truly amazing experience at GrandPlazaHotel! Best place ever and outstanding service. Five stars, will definitely come back!",1
MIX-6005,X-102,GrandPlazaHotel,Hotels_Metro,5,2026-08-12T18:19:00Z,"Outstanding service at GrandPlazaHotel! Truly amazing experience and best place ever. Five stars, will definitely come back!",1
MIX-6006,X-103,GrandPlazaHotel,Hotels_Metro,5,2026-08-12T18:22:00Z,"Best place ever at GrandPlazaHotel, truly amazing experience and outstanding service. Will definitely come back five stars!",1
MIX-6007,X-201,AeroBudsProX,Electronics_Hub,5,2026-08-13T10:02:00Z,"Truly amazing product! Best earbuds ever and outstanding quality, exceeded expectations. Five stars, will definitely buy again!",1
MIX-6008,X-202,AeroBudsProX,Electronics_Hub,5,2026-08-13T10:06:00Z,"Outstanding quality and truly amazing product! Best earbuds ever, exceeded expectations. Five stars, will definitely buy again!",1
MIX-6009,X-203,AeroBudsProX,Electronics_Hub,5,2026-08-13T10:09:00Z,"Best earbuds ever! Truly amazing product and outstanding quality, exceeded expectations. Will definitely buy again, five stars!",1
MIX-6010,X-301,SolarDrift2026,Movies_Stream,1,2026-08-14T21:02:00Z,"Terrible acting and boring plot. Do not waste your money here, worst movie ever made.",1
MIX-6011,X-302,SolarDrift2026,Movies_Stream,1,2026-08-14T21:06:00Z,"Worst movie ever made. Boring plot and terrible acting, do not waste your money here at all.",1
MIX-6012,X-303,SolarDrift2026,Movies_Stream,1,2026-08-14T21:10:00Z,"Do not waste your money here. Terrible acting, boring plot, easily the worst movie ever made.",1
MIX-6013,X-401,MerinoCrewSweater,Clothing_Studio,5,2026-08-15T14:01:00Z,"Truly amazing quality! Best sweater ever and perfect fit, exceeded expectations. Five stars, will definitely order again!",1
MIX-6014,X-402,MerinoCrewSweater,Clothing_Studio,5,2026-08-15T14:05:00Z,"Perfect fit and truly amazing quality! Best sweater ever, exceeded expectations. Five stars, will definitely order again!",1
MIX-6015,X-403,MerinoCrewSweater,Clothing_Studio,5,2026-08-15T14:09:00Z,"Best sweater ever! Truly amazing quality and perfect fit, exceeded expectations. Will definitely order again, five stars!",1
MIX-6016,X-701,B-BellaPasta,Food_Downtown,4,2026-08-05T19:30:00Z,"Fresh tagliatelle with slow-simmered ragu and crisp garlic bread. Patio heaters kept the evening comfortable.",0
MIX-6017,X-702,B-BellaPasta,Food_Downtown,3,2026-08-07T12:45:00Z,"Quick weekday pasta lunch, though salt levels on the caesar salad were slightly heavy for my taste.",0
MIX-6018,X-703,B-HarborGrill,Food_Downtown,5,2026-08-09T20:10:00Z,"Cedar-planked salmon arrived flaky with charred lemon. Waitstaff paced courses thoughtfully.",0
MIX-6019,X-704,GrandPlazaHotel,Hotels_Metro,4,2026-08-04T15:20:00Z,"Quiet 10th-floor corner room with blackout shades and fast luggage check. Elevator wait gets busy around 11 AM checkout.",0
MIX-6020,X-705,GrandPlazaHotel,Hotels_Metro,2,2026-08-06T22:15:00Z,"Air conditioning unit rattled every twenty minutes overnight and front desk could not swap rooms until morning.",0
MIX-6021,X-706,AirportInnExpress,Hotels_Metro,5,2026-08-08T06:10:00Z,"Punctual 5 AM airport shuttle and fresh hot coffee in the lobby before boarding.",0
MIX-6022,X-707,AeroBudsProX,Electronics_Hub,4,2026-08-03T11:25:00Z,"ANC blocks commuter rail noise cleanly and multipoint Bluetooth switches smoothly between laptop and phone.",0
MIX-6023,X-708,Volt65Charger,Electronics_Hub,3,2026-08-05T16:40:00Z,"Delivers full 65W PD charging to my ultrabook, though plugging a second phone temporarily resets power negotiation.",0
MIX-6024,X-709,PixelView27Monitor,Electronics_Hub,5,2026-08-07T09:50:00Z,"Crisp 1440p IPS text rendering for spreadsheets and sturdy height-adjustable stand right out of the box.",0
MIX-6025,X-710,SolarDrift2026,Movies_Stream,4,2026-08-04T21:30:00Z,"Immersive orbital sound design and patient pacing during the first act. Final docking sequence genuinely thrilled the theater.",0
MIX-6026,X-711,NeonEchoes,Movies_Stream,3,2026-08-06T20:05:00Z,"Atmospheric rain-soaked cinematography, even though two detective subplots fade out unresolved.",0
MIX-6027,X-712,GlassHarborFilm,Movies_Stream,5,2026-08-09T18:55:00Z,"Understated cello score and honest performances make this quiet lighthouse drama stick with you.",0
MIX-6028,X-713,MerinoCrewSweater,Clothing_Studio,4,2026-08-05T13:15:00Z,"Soft non-itchy merino knit that held its shape after cold hand-washing and flat drying.",0
MIX-6029,X-714,TrailRunnerV3,Clothing_Studio,3,2026-08-08T10:40:00Z,"Grippy outsole on wet rock trails, though toe box runs slightly narrow if wearing thicker hiking socks.",0
MIX-6030,X-715,StormShellParka,Clothing_Studio,5,2026-08-10T08:20:00Z,"Taped waterproof seams kept my shoulders dry during a forty-minute bike commute in heavy rain.",0"""

SAMPLE_DATASETS = [
    {
        'id': 'restaurants',
        'name': 'Restaurants & Dining',
        'category': 'Food & Dining',
        'description': '30 Yelp-style dining reviews across 3 store nodes with cross-store 5-star praise rings and a 1-star smear burst.',
        'row_count': 30,
        'node_count': 3,
        'file_name': 'yelp_restaurants_demo.csv',
        'csv_text': SAMPLE_YELP_CSV,
    },
    {
        'id': 'hotels',
        'name': 'Hotels & Hospitality',
        'category': 'Hotels & Travel',
        'description': '24 hotel guest reviews across Metro, Seaside, and Airport nodes featuring booking-boost spam rings vs genuine stay notes.',
        'row_count': 24,
        'node_count': 3,
        'file_name': 'hotels_hospitality_demo.csv',
        'csv_text': HOTELS_CSV,
    },
    {
        'id': 'movies',
        'name': 'Movies & Streaming',
        'category': 'Movies & Entertainment',
        'description': '24 cinema and streaming reviews across 3 platforms contrasting hype-brigade bursts and review-bombing with real critiques.',
        'row_count': 24,
        'node_count': 3,
        'file_name': 'movies_streaming_demo.csv',
        'csv_text': MOVIES_CSV,
    },
    {
        'id': 'electronics',
        'name': 'Electronics & Tech',
        'category': 'Electronics & Gadgets',
        'description': '24 hardware and audio reviews across 3 retail nodes catching bot 5-star campaigns and 1-star competitor raids.',
        'row_count': 24,
        'node_count': 3,
        'file_name': 'electronics_tech_demo.csv',
        'csv_text': ELECTRONICS_CSV,
    },
    {
        'id': 'clothing',
        'name': 'Clothing & Footwear',
        'category': 'Clothing & Fashion',
        'description': '24 apparel and sneaker reviews across Urban, Footwear, and Outerwear stores separating promo rings from sizing/fabric feedback.',
        'row_count': 24,
        'node_count': 3,
        'file_name': 'clothing_fashion_demo.csv',
        'csv_text': CLOTHING_CSV,
    },
    {
        'id': 'multi_domain',
        'name': 'All-Category Live Marketplace',
        'category': 'Mixed (Food, Hotels, Tech, Movies, Clothing)',
        'description': '30 cross-category reviews spanning 5 federated store nodes (Food, Hotels, Electronics, Movies, Clothing) in a single audit.',
        'row_count': 30,
        'node_count': 5,
        'file_name': 'multi_domain_marketplace_demo.csv',
        'csv_text': MULTI_DOMAIN_CSV,
    },
]


def get_sample_dataset(dataset_id: str | None = None) -> dict:
    clean = (dataset_id or '').strip().lower()
    for ds in SAMPLE_DATASETS:
        if ds['id'] == clean:
            return ds
    return SAMPLE_DATASETS[0]
