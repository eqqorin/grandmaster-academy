import test from 'node:test';import assert from 'node:assert/strict';
import {squareDescription} from '../board-access144.js';
test('drawn selection, target and last-move markers translate to screen-reader descriptions',()=>{
 assert.equal(squareDescription('e2','e2 w p',['sq','selected']),'White pawn. Selected square');
 assert.equal(squareDescription('e4','e4',['sq','legal']),'Empty square. Legal move target');
 assert.equal(squareDescription('d4','d4 white pawn',['sq','last']),'Last move square');
 assert.equal(squareDescription('e2','e2 white pawn',['chosen','target']),'Selected square. Legal move target');
 assert.equal(squareDescription('b6','b6 white knight',['last','st-legal'],true),'');
 assert.equal(squareDescription('e4','e4',['legal'],true),'Empty square');
});
