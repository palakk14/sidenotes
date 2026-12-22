// Temporary examples for previewing long lists and archive folders.
export const samplePosts = [
  ["06 Dec", "Cinema", "The seats in the back row", "We bought tickets for the wrong film and stayed for the soundtrack. By the credits we were humming along."],
  ["02 Dec", "Music", "Side B of the mixtape", "Someone recorded a weather report between two songs. I kept it in the playlist for the sound of rain in the forecast."],
  ["29 Nov", "Travel", "A window seat to nowhere", "The train slowed down beside a field of marigolds. For once I put my phone away before I took a picture."],
  ["26 Nov", "Books", "Notes from a previous reader", "In the margin of chapter seven someone had written ‘call her’. I wonder if they did."],
  ["22 Nov", "Letters", "Postcards I never sent", "I wrote the first one at a café and forgot to buy a stamp. Six trips later they live together in a biscuit tin."],
  ["17 Nov", "Photography", "The last frame on the roll", "I saved the last shot for a beautiful view and ended up taking a photo of our shoes drying by the door."],
  ["14 Nov", "Recipes", "Tea for three", "The recipe says two cardamom pods. My sister crushes four and calls it a family secret."],
  ["10 Nov", "Sketches", "Drawing with my left hand", "The buildings all lean to one side. Somehow the crooked street looks more like the place I remember."],
  ["04 Nov", "Keepsakes", "A pocket full of ticket stubs", "I emptied my winter coat and found two cinema tickets, a receipt for coffee and an entire Saturday afternoon."],
  ["30 Oct", "Gardening", "A new leaf on the windowsill", "The cutting finally grew roots. I moved it out of the jam jar today and gave it a tiny blue pot."],
  ["25 Oct", "Poetry", "After the last bus", "The streetlight keeps a little pool of gold for everyone who missed the bus."],
  ["20 Oct", "Weekends", "A Sunday with no plans", "At noon we walked out for bread and came back with flowers, a crossword and no bread."],
  ["16 Oct", "Style", "The red cardigan", "I sewed a pearl button onto the sleeve. It was the only one in the box that didn’t match."],
  ["11 Oct", "Places", "The café around the corner", "My favourite table has a wobble. The owner keeps a folded train timetable under one leg."],
  ["03 Oct", "Dreams", "A house with two skies", "Last night the kitchen window looked out on sunrise and the bedroom was still full of stars."],
].map(([date, folder, title, body]) => ({
  slug: title.toLowerCase().replaceAll(" ", "-"),
  date, folder, title, body, blog: true,
}));
