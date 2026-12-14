"""Clearly labeled Yelp-schema demonstration dataset for testing and viva demos."""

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
YLP-1030,U-715,B-HarborGrill,Yelp_Harbor,4,2026-03-15T18:20:00Z,"Grilled oysters with herb butter were flavorful and the sourdough soaked up the broth nicely. Worth booking ahead for sunset.",0
"""
