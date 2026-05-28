import IWCodecBaseClass from './IWCodecBaseClass';
import { Block } from './IWStructures';

export default class IWEncoder extends IWCodecBaseClass {

	constructor(bytemap) {
		super();
		this.width = bytemap.width;
		this.height = bytemap.height;
		this.inverseWaveletTransform(bytemap);
		this.createBlocks(bytemap);
	}
	inverseWaveletTransform(bytemap) {
		// LOOP ON SCALES
		for (var scale = 1; scale < 32; scale <<= 1) {
			//сначала строки
			this.filter_fh(scale, bytemap);
			//потом столбцы
			this.filter_fv(scale, bytemap);
		}
		return bytemap;
	}
	filter_fv(s, bitmap) {
		var kmax = Math.floor((bitmap.height - 1) / s);
		for (var i = 0; i < bitmap.width; i += s) {
			//Prediction 
			for (var k = 1; k <= kmax; k += 2) {
				if ((k - 3 >= 0) && (k + 3 <= kmax)) {
					bitmap[k * s][i] -= (9 * (bitmap[(k - 1) * s][i] + bitmap[(k + 1) * s][i]) - (bitmap[(k - 3) * s][i] + bitmap[(k + 3) * s][i]) + 8) >> 4;
				} else if (k + 1 <= kmax) {
					bitmap[k * s][i] -= (bitmap[(k - 1) * s][i] + bitmap[(k + 1) * s][i] + 1) >> 1;
				} else {
					bitmap[k * s][i] -= bitmap[(k - 1) * s][i];
				}
			}
			//Lifting
			for (var k = 0; k <= kmax; k += 2) {
				var a, b, c, d;
				//-------------
				if (k - 1 < 0) {
					a = 0;
				} else {
					a = bitmap[(k - 1) * s][i];
				}
				//-------------
				if (k - 3 < 0) {
					c = 0;
				} else {
					c = bitmap[(k - 3) * s][i];
				}
				//-------------
				if (k + 1 > kmax) {
					b = 0;
				} else {
					b = bitmap[(k + 1) * s][i];
				}
				//-------------
				if (k + 3 > kmax) {
					d = 0;
				} else {
					d = bitmap[(k + 3) * s][i];
				}
				//-------------
				bitmap[k * s][i] += (9 * (a + b) - (c + d) + 16) >> 5;
			}
		}
	}
	filter_fh(s, bitmap) {
		var kmax = Math.floor((bitmap.width - 1) / s);
		for (var i = 0; i < bitmap.height; i += s) {
			//Prediction 
			for (var k = 1; k <= kmax; k += 2) {
				if ((k - 3 >= 0) && (k + 3 <= kmax)) {
					bitmap[i][k * s] -= (9 * (bitmap[i][(k - 1) * s] + bitmap[i][(k + 1) * s]) - (bitmap[i][(k - 3) * s] + bitmap[i][(k + 3) * s]) + 8) >> 4;
				} else if (k + 1 <= kmax) {
					bitmap[i][k * s] -= (bitmap[i][(k - 1) * s] + bitmap[i][(k + 1) * s] + 1) >> 1;
				} else {
					bitmap[i][k * s] -= bitmap[i][(k - 1) * s];
				}
			}
			//Lifting
			for (var k = 0; k <= kmax; k += 2) {
				var a, b, c, d;
				if (k - 1 < 0) {
					a = 0;
				} else {
					a = bitmap[i][(k - 1) * s];
				}
				if (k - 3 < 0) {
					c = 0;
				} else {
					c = bitmap[i][(k - 3) * s];
				}
				if (k + 1 > kmax) {
					b = 0;
				} else {
					b = bitmap[i][(k + 1) * s];
				}
				if (k + 3 > kmax) {
					d = 0;
				} else {
					d = bitmap[i][(k + 3) * s];
				}
				bitmap[i][k * s] += (9 * (a + b) - (c + d) + 16) >> 5;
			}
		}
	}

	createBlocks(bitmap) {
		var blockRows = Math.ceil(this.height / 32);
		var blockCols = Math.ceil(this.width / 32);
		var length = blockRows * blockCols;
		var buffer = new ArrayBuffer(length << 11);  // выделяем память под все блоки
		this.blocks = [];
		for (var r = 0; r < blockRows; r++) {
			for (var c = 0; c < blockCols; c++) {
				var block = new Block(buffer, (r * blockCols + c) << 11, true);
				for (var i = 0; i < 1024; i++) {
					/*var bits = [];
					for (var j = 0; j < 10; j++) {
						bits.push((i & Math.pow(2, j)) >> j);
					}
					var row = 16 * bits[1] + 8 * bits[3] + 4 * bits[5] + 2 * bits[7] + bits[9];
					var col = 16 * bits[0] + 8 * bits[2] + 4 * bits[4] + 2 * bits[6] + bits[8];*/
					var val = 0;
					if (bitmap[this.zigzagRow[i] + 32 * r]) {
						val = bitmap[this.zigzagRow[i] + 32 * r][this.zigzagCol[i] + 32 * c];
						val = val || 0;
					}
					block.setCoef(i, val);
				}
				this.blocks.push(block);
			}
		}
		buffer = new ArrayBuffer(length << 11);
		this.eblocks = new Array(length);
		for (var i = 0; i < length; i++) {
			this.eblocks[i] = new Block(buffer, i << 11, true);
		}
	}

	encodeSlice(zp) {
		this.zp = zp;
		if (!this.is_null_slice()) {
			for (var i = 0; i < this.blocks.length; i++) {
				var block = this.blocks[i];
				var eblock = this.eblocks[i];
				this.preliminaryFlagComputation(block, eblock);
				if (this.blockBandEncodingPass()) {
					this.bucketEncodingPass(eblock);
					this.newlyActiveCoefficientEncodingPass(block, eblock);
				}
				this.previouslyActiveCoefficientEncodingPass(block, eblock);
			}
		}
		return this.finish_code_slice();
	}
	previouslyActiveCoefficientEncodingPass(block, eblock) {
		var boff = 0;
		var step = this.quant_hi[this.curband];
		var indices = this.getBandBuckets(this.curband);
		for (var i = indices.from; i <= indices.to; i++,
			boff++) {
			for (var j = 0; j < 16; j++) {
				if (this.coeffstate[boff][j] & this.ACTIVE) {
					if (!this.curband) {
						step = this.quant_lo[j];
					}
					var des = 0;
					var coef = Math.abs(block.buckets[i][j]);
					var ecoef = eblock.buckets[i][j];
					var pix = coef >= ecoef ? 1 : 0;
					if (ecoef <= 3 * step) {
						this.zp.encode(pix, this.inreaseCoefCtx, 0);
						//coef += step >> 2;
					} else {
						this.zp.IWencode(pix);
					}
					eblock.buckets[i][j] = ecoef - (pix ? 0 : step) + (step >> 1);
				}
			}
		}
	}
	newlyActiveCoefficientEncodingPass(block, eblock) {
		//bucket offset
		var boff = 0;
		var indices = this.getBandBuckets(this.curband);
		var step = this.quant_hi[this.curband];
		for (var i = indices.from; i <= indices.to; i++,
			boff++) {
			if (this.bucketstate[boff] & this.NEW) {
				var shift = 0;
				if (this.bucketstate[boff] & this.ACTIVE) {
					shift = 8;
				}
				var bucket = block.buckets[i];
				var ebucket = eblock.buckets[i];
				var np = 0;
				for (var j = 0; j < 16; j++) {
					if (this.coeffstate[boff][j] & this.UNK) {
						np++;
					}
				}
				for (var j = 0; j < 16; j++) {
					if (this.coeffstate[boff][j] & this.UNK) {
						var ip = Math.min(7, np);
						this.zp.encode((this.coeffstate[boff][j] & this.NEW) ? 1 : 0, this.activateCoefCtx, shift + ip);
						if (this.coeffstate[boff][j] & this.NEW) {
							this.zp.IWencode((bucket[j] < 0) ? 1 : 0);
							np = 0;
							if (!this.curband) {
								step = this.quant_lo[j];
							}
							ebucket[j] = (step + (step >> 1) - (step >> 3));
							ebucket[j] = (step + (step >> 1));
						}
						if (np) {
							np--;
						}
					}
				}
			}
		}
	}
	bucketEncodingPass(eblock) {
		var indices = this.getBandBuckets(this.curband);
		var boff = 0;
		for (var i = indices.from; i <= indices.to; i++,
			boff++) {
			if (!(this.bucketstate[boff] & this.UNK)) {
				continue;
			}
			var n = 0;
			if (this.curband) {
				var t = 4 * i;
				for (var j = t; j < t + 4; j++) {
					if (eblock.getCoef(j)) {
						n++;
					}
				}
				if (n === 4) {
					n--;
				}
			}
			if (this.bbstate & this.ACTIVE) {
				//как и + 4
				n |= 4;
			}
			this.zp.encode((this.bucketstate[boff] & this.NEW) ? 1 : 0, this.decodeCoefCtx, n + this.curband * 8);
		}
	}
	blockBandEncodingPass() {
		var indices = this.getBandBuckets(this.curband);
		var bcount = indices.to - indices.from + 1;
		if (bcount < 16 || (this.bbstate & this.ACTIVE)) {
			this.bbstate |= this.NEW;
		} else if (this.bbstate & this.UNK) {
			this.zp.encode(this.bbstate & this.NEW ? 1 : 0, this.decodeBucketCtx, 0);
		}
		return this.bbstate & this.NEW;
	}
	preliminaryFlagComputation(block, eblock) {
		this.bbstate = 0;
		var bstatetmp = 0;
		var indices = this.getBandBuckets(this.curband);
		var step = this.quant_hi[this.curband];
		if (this.curband) {
			var boff = 0;
			for (var j = indices.from; j <= indices.to; j++, boff++) {
				bstatetmp = 0;
				var bucket = block.buckets[j];
				var ebucket = eblock.buckets[j];
				for (var k = 0; k < bucket.length; k++) {
					//var index = k + 16 * boff;
					if (ebucket[k]) {
						this.coeffstate[boff][k] = this.ACTIVE;
					} else if (bucket[k] >= step || bucket[k] <= -step) {
						this.coeffstate[boff][k] = this.UNK | this.NEW;
					} else {
						this.coeffstate[boff][k] = this.UNK;
					}
					bstatetmp |= this.coeffstate[boff][k];
				}
				this.bucketstate[boff] = bstatetmp;
				this.bbstate |= bstatetmp;
			}
		} else {
			var bucket = block.buckets[0];
			var ebucket = eblock.buckets[0];
			for (var k = 0; k < bucket.length; k++) {
				step = this.quant_lo[k];
				if (this.coeffstate[0][k] !== this.ZERO) {
					if (ebucket[k]) {
						this.coeffstate[0][k] = this.ACTIVE;
					} else if (bucket[k] >= step || bucket[k] <= -step) {
						this.coeffstate[0][k] = this.UNK | this.NEW;
					} else {
						this.coeffstate[0][k] = this.UNK;
					}
				}
				bstatetmp |= this.coeffstate[0][k];
			}
			this.bucketstate[0] = bstatetmp;
			this.bbstate |= bstatetmp;
		}
	}
}