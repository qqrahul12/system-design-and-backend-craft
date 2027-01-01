Suggest up to 4 practical actions for a cinema, based only on these measured figures.
Revenue ${grossRevenue}, {occupancy}% of seats sold in showings with sales, food and drink revenue ${concessionsRevenue}, {attachRate} food orders per 100 seats.
Best sellers: {topTitles}. Leading genre: {leadingGenre}.
Return ONLY a JSON array of objects with these keys:
"id", "type" (DYNAMIC_PRICING, SUPPLY_CHAIN_FORECAST, PROGRAMMING_OPTIMIZATION or AUDIENCE_RETARGETING), "title", "severity" (HIGH, MEDIUM or LOW),
"projectedLift" (the expected effect in words, never a number), "recommendedAction" (a short button label), "description" (2 sentences).
Do not estimate or invent any number that is not listed above.
