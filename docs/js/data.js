'use strict';
/* =====================================================================
   NUMBERS: exact counts and odds, worked out once by going through every possible deal (tools/odds.js).
   ===================================================================== */
// How often each kind of hand is the best one: index 0 high card ... 8 straight flush, 9 royal flush.
const HAND_N5 = [1302540,1098240,123552,54912,10200,5108,3744,624,36,4];                      // 5 of 52 cards
const HAND_N6 = [6612900,9730740,2532816,732160,361620,205792,165984,14664,1656,188];               // 6 of 52 cards
const HAND_N7 = [23294460,58627800,31433400,6461620,6180020,4047644,3473184,224848,37260,4324];       // 7 of 52 cards
const HAND_N7S = [233100,2316600,3157056,607200,1169940,175560,633024,44640,8700,1860];          // 7 of the 36 cards of the short deck
/* Hands, draws and starting hands in Texas Hold'em.
   [id, kind, strength 1..5, outs, which ends are open, example own cards, example board, which example cards belong to it,
    odds: with the 2 starting cards, on the flop, on the turn, on the river (null: cannot occur then)]
   Made hands: the chance that this is exactly your best hand. Top pair, overpair and set are counted with your own cards
   set apart from the board. Draws: the chance that you hold the draw at that point, with at least one own card in it. */
const COMBOS = [
  ["highcard","made",1,0,"","As Jd","9h 6c 3s","10000",[0.941176,0.501177,0.324822,0.174119]],
  ["pair","made",2,0,"","Ts 9d","Th 6c 3s","10100",[0.0588235,0.422569,0.477969,0.438225]],
  ["toppair","made",3,0,"","Ks Qd","Kh 8c 3s","10100",[null,0.0845138,0.0637292,0.0417358]],
  ["overpair","made",4,0,"","Qs Qd","Jh 7c 2s","11000",[null,0.0105642,0.00637292,0.00347798]],
  ["twopair","made",4,0,"","Js 8d","Jh 8c 3s","11110",[null,0.047539,0.124411,0.234955]],
  ["trips","made",4,0,"","Ks 8d","8h 8c 3s","01110",[null,0.0211285,0.0359633,0.0482987]],
  ["set","made",5,0,"","8s 8d","Kh 8c 3s","11010",[null,0.00633854,0.00719266,0.00689981]],
  ["straight","made",4,0,"","9c 8d","7s 6h 5c","11111",[null,0.00392465,0.0177626,0.0461938]],
  ["flush","made",5,0,"","Ad Jd","8d 6d 2d","11111",[null,0.0019654,0.0101084,0.0302549]],
  ["fullhouse","made",5,0,"","Ks Kh","Kd 4c 4s","11111",[null,0.00144058,0.00815305,0.025961]],
  ["quads","made",5,0,"","Qs Qh","Qd Qc 7s","11110",[null,0.000240096,0.000720288,0.00168067]],
  ["sflush","made",5,0,"","9h 8h","7h 6h 5h","11111",[null,0.0000138517,0.0000813419,0.000278507]],
  ["royal","made",5,0,"","As Ks","Qs Js Ts","11111",[null,0.00000153908,0.00000923446,0.0000323206]],
  ["flushdraw","draw",3,9,"","Ah 7h","Kh 9h 2c","11110",[null,0.0429172,0.0971572,null]],
  ["backdoor","draw",1,0,"","Ah 7h","Kh 9c 2d","11100",[null,0.293553,null,null]],
  ["oesd","draw",3,8,"both","Jc Ts","Qh 9d 2c","11110",[null,0.0301413,0.0578871,null]],
  ["dgut","draw",3,8,"two","9c 7d","Js 8h 5c","11111",[null,0.00315203,0.0140835,null]],
  ["gutshot","draw",2,4,"one","6s 5c","9d 8h Kc","11110",[null,0.0992889,0.17086,null]],
  ["overcards","draw",2,6,"","As Kd","Qh 7c 2d","11000",[null,0.0501177,0.0216548,null]],
  ["combo","draw",4,15,"both","9h 8h","7c 6h Kh","11111",[null,0.00180534,0.00809701,null]],
  ["pocketpair","start",4,0,"","8s 8d","","11",[0.0588235,null,null,null]],
  ["premium","start",5,0,"","As Kd","","11",[0.025641,null,null,null]],
  ["broadway","start",3,0,"","Kc Jd","","11",[0.143288,null,null,null]],
  ["suited","start",2,0,"","Kh 7h","","11",[0.235294,null,null,null]],
  ["connectors","start",2,0,"","9c 8d","","11",[0.156863,null,null,null]],
  ["suitedconn","start",3,0,"","9h 8h","","11",[0.0392157,null,null,null]],
  ["weakace","start",1,0,"","As 6d","","11",[0.0965309,null,null,null]]
];
if (typeof module !== 'undefined' && module.exports) module.exports = { HAND_N5, HAND_N6, HAND_N7, HAND_N7S, COMBOS };
