/**
 * Turns the bursts of sound that the emulator makes, one per frame, into a steady stream.
 *
 * This runs on the browser's audio thread, so it keeps going while the page is busy.
 * - A cushion of sound is kept waiting, to be used up when a frame arrives late.
 * - The game and the sound card never run at exactly the same speed. Tiny differences are
 *   evened out by playing up to 1% faster or slower, which nobody can hear.
 * - For everything beyond that (2x to 8x speed, slow devices) pieces are left out or
 *   repeated, joined where the waves match. The music gets faster or slower, but its
 *   pitch stays the same.
 *
 * The page loads this file as well, for browsers without AudioWorklet.
 */
(function(scope) {
	var RING = 1 << 17;
	var MASK = RING - 1;
	var BLOCK = 128;      // Samples taken over from the input at a time
	var FADE = 256;       // Length of the crossfade where two pieces are joined
	var SEEK = 300;       // How far around the wanted place to look for matching waves
	var SEGMENT = 1024;   // Shortest piece to play in between two joints
	var RESERVE = FADE + BLOCK;
	var CUSHION_MIN = 0.09; // Seconds of sound to keep waiting
	var CUSHION_MAX = 0.2;

	// Windowed sinc filters for reading in between two samples
	var TAPS = 16;
	var PHASES = 256;
	var SINC = new Float32Array((PHASES + 1) * TAPS);
	for (var p = 0; p <= PHASES; ++p) {
		var sum = 0;
		for (var t = 0; t < TAPS; ++t) {
			var x = t - (TAPS / 2 - 1) - p / PHASES;
			var w = 0.5 + 0.5 * Math.cos(Math.PI * x / (TAPS / 2));
			var v = Math.abs(x) >= TAPS / 2 ? 0 : (x ? Math.sin(Math.PI * x) / (Math.PI * x) : 1) * w;
			SINC[p * TAPS + t] = v;
			sum += v;
		}
		for (t = 0; t < TAPS; ++t) {
			SINC[p * TAPS + t] /= sum;
		}
	}

	function AudioStream(inputRate, outputRate) {
		this.inputRate = inputRate;
		this.outputRate = outputRate;
		this.ratio = inputRate / outputRate;

		// Sound from the emulator. Positions keep counting up, the mask wraps them.
		this.inL = new Float32Array(RING);
		this.inR = new Float32Array(RING);
		this.written = 0;
		this.next = 0;

		// Sound at normal speed, about to be resampled
		this.midL = new Float32Array(4096);
		this.midR = new Float32Array(4096);
		this.midEnd = TAPS;
		this.midPos = 0;

		this.cushion = CUSHION_MIN;
		this.speed = 1;       // Speed at which sound really comes in
		this.received = 0;
		this.elapsed = 0;
		this.fine = 1;
		this.stretching = false;
		this.sinceJoint = 0;
		this.debt = 0;        // Samples to leave out (or repeat, if negative) at the next joint

		this.waiting = true;  // Filling the cushion before starting
		this.fadeIn = false;
		this.paused = false;
		this.flushing = false;
		this.repeats = 0;
		this.gain = 0;
		this.stats = { gaps: 0, repeats: 0, joints: 0 };
	}

	AudioStream.prototype.message = function(data) {
		if (data.left) {
			this.push(data.left, data.right);
		} else if (data.type == 'pause') {
			this.paused = data.paused;
			this.received = this.elapsed = 0;
		} else if (data.type == 'speed') {
			this.speed = data.speed;
			this.received = this.elapsed = 0;
		} else if (data.type == 'flush') {
			this.flushing = true;
		}
	};

	AudioStream.prototype.push = function(left, right) {
		for (var i = 0; i < left.length; ++i) {
			this.inL[(this.written + i) & MASK] = left[i];
			this.inR[(this.written + i) & MASK] = right[i];
		}
		this.written += left.length;
		this.received += left.length;
		if (this.written - this.next > RING / 2) {
			// Nothing was played for a while, so there's no use in keeping it
			this.next = this.written - this.wanted();
		}
	};

	/** The number of samples that should be waiting. */
	AudioStream.prototype.wanted = function() {
		return Math.min(this.cushion * this.inputRate * Math.max(this.speed, 1), RING / 4);
	};

	AudioStream.prototype.measure = function(count) {
		this.elapsed += count;
		if (this.elapsed < this.outputRate / 4) {
			return;
		}
		var speed = this.received / (this.elapsed * this.ratio);
		this.speed += (Math.min(Math.max(speed, 0.25), 16) - this.speed) * 0.4;
		this.received = this.elapsed = 0;
		this.cushion = Math.max(CUSHION_MIN, this.cushion * 0.995);
		var off = Math.abs(this.speed - 1);
		this.stretching = off > (this.stretching ? 0.02 : 0.05);
	};

	/** Finds the place near a position where the sound best continues what is playing now. */
	AudioStream.prototype.findMatch = function(position, low, high) {
		var best = position;
		var bestScore = -Infinity;
		var self = this;
		function score(at, step) {
			var cross = 0;
			var energy = 1e-6;
			for (var i = 0; i < FADE; i += step) {
				var a = self.inL[(self.next + i) & MASK] + self.inR[(self.next + i) & MASK];
				var b = self.inL[(at + i) & MASK] + self.inR[(at + i) & MASK];
				cross += a * b;
				energy += b * b;
			}
			return cross / Math.sqrt(energy);
		}
		function look(from, to, step, detail) {
			for (var at = Math.max(from, low); at <= Math.min(to, high); at += step) {
				var s = score(at, detail);
				if (s > bestScore) {
					bestScore = s;
					best = at;
				}
			}
		}
		look(position - SEEK, position + SEEK, 4, 4);
		bestScore = -Infinity;
		look(best - 3, best + 3, 1, 2);
		return best;
	};

	/** Continues at another place in the sound, blending over to it. */
	AudioStream.prototype.jump = function(distance) {
		var position = Math.round(this.next + distance);
		var low = Math.max(this.written - RING + 4096, 0);
		var high = this.written - FADE;
		if (distance > 0) {
			low = Math.max(low, this.next);
		} else {
			high = Math.min(high, this.next - 64);
		}
		if (high < low) {
			return 0;
		}
		position = Math.min(Math.max(position, low), high);
		var to = this.findMatch(position, low, high);
		for (var i = 0; i < FADE; ++i) {
			var mix = 0.5 - 0.5 * Math.cos(Math.PI * (i + 0.5) / FADE);
			var a = (this.next + i) & MASK;
			var b = (to + i) & MASK;
			this.midL[this.midEnd] = this.inL[a] * (1 - mix) + this.inL[b] * mix;
			this.midR[this.midEnd++] = this.inR[a] * (1 - mix) + this.inR[b] * mix;
		}
		var moved = to - this.next;
		this.next = to + FADE;
		this.sinceJoint = 0;
		++this.stats.joints;
		return moved;
	};

	/** Adds the next piece to the normal speed sound. */
	AudioStream.prototype.advance = function() {
		// Make room
		if (this.midEnd > 2048) {
			var drop = Math.floor(this.midPos);
			this.midL.copyWithin(0, drop, this.midEnd);
			this.midR.copyWithin(0, drop, this.midEnd);
			this.midPos -= drop;
			this.midEnd -= drop;
		}

		var fill = this.written - this.next;
		var wanted = this.wanted();
		var i;

		if (this.waiting && fill >= wanted) {
			this.waiting = false;
			this.fadeIn = true;
			this.repeats = 0;
			this.debt = 0;
		}
		if (this.waiting) {
			for (i = 0; i < BLOCK; ++i) {
				this.midL[this.midEnd] = this.midR[this.midEnd++] = 0;
			}
			return;
		}

		if (fill < RESERVE) {
			// The emulator is late. Bridge that by repeating the last bit of sound.
			if (fill >= FADE && this.repeats < 6) {
				++this.repeats;
				++this.stats.repeats;
				this.cushion = Math.min(this.cushion * 1.15, CUSHION_MAX);
				if (this.jump(-700)) {
					return;
				}
			}
			// Out of sound, so let it fade away until there is enough again
			++this.stats.gaps;
			this.waiting = true;
			for (i = 0; i < BLOCK; ++i) {
				var on = i < fill ? 1 - i / Math.min(fill, BLOCK) : 0;
				this.midL[this.midEnd] = this.inL[(this.next + i) & MASK] * on;
				this.midR[this.midEnd++] = this.inR[(this.next + i) & MASK] * on;
			}
			this.next += Math.min(fill, BLOCK);
			return;
		}
		if (fill > wanted * 0.7) {
			this.repeats = 0;
		}

		if (this.stretching) {
			// Follow the speed of the emulator, and steer towards the wanted cushion
			this.fine = 1;
			var correction = Math.min(Math.max((fill - wanted) / wanted, -0.5), 1) * 0.25;
			var due = BLOCK * (this.speed * (1 + correction) - 1);
			this.debt += due;
			if (this.sinceJoint >= SEGMENT && Math.abs(this.debt) > 200) {
				this.debt -= this.jump(this.debt);
				this.debt = Math.min(Math.max(this.debt, -2000), wanted);
				return;
			}
		} else {
			this.debt = 0;
			var error = Math.min(Math.max((fill - wanted) / wanted, -1), 1);
			this.fine += (1 + error * 0.01 - this.fine) * 0.01;
			if (fill > wanted * 2.5 && this.sinceJoint >= SEGMENT) {
				this.jump(fill - wanted);
				return;
			}
		}

		for (i = 0; i < BLOCK; ++i) {
			var level = this.fadeIn ? i / BLOCK : 1;
			this.midL[this.midEnd] = this.inL[(this.next + i) & MASK] * level;
			this.midR[this.midEnd++] = this.inR[(this.next + i) & MASK] * level;
		}
		this.fadeIn = false;
		this.next += BLOCK;
		this.sinceJoint += BLOCK;
	};

	/** Fills two arrays with sound for the speakers. */
	AudioStream.prototype.pull = function(left, right) {
		var count = left.length;
		var ramp = 1 / (this.outputRate * 0.005); // Fade in and out within 5 ms
		if (!this.paused) {
			this.measure(count);
		}
		for (var i = 0; i < count; ++i) {
			var silence = this.paused || this.flushing;
			if (silence && this.gain <= 0) {
				if (this.flushing) {
					this.next = this.written;
					this.midPos = this.midEnd - TAPS;
					this.flushing = false;
					this.waiting = true;
				}
				if (this.paused) {
					left[i] = right[i] = 0;
					continue;
				}
			}
			while (this.midPos + TAPS >= this.midEnd) {
				this.advance();
			}
			this.gain = silence ? Math.max(this.gain - ramp, 0) : Math.min(this.gain + ramp, 1);

			var base = Math.floor(this.midPos);
			var row = Math.round((this.midPos - base) * PHASES) * TAPS;
			var l = 0;
			var r = 0;
			for (var t = 0; t < TAPS; ++t) {
				l += this.midL[base + t] * SINC[row + t];
				r += this.midR[base + t] * SINC[row + t];
			}
			left[i] = l * this.gain;
			right[i] = r * this.gain;
			this.midPos += this.ratio * this.fine;
		}
	};

	if (scope.registerProcessor) {
		scope.registerProcessor('gba-audio', class extends AudioWorkletProcessor {
			constructor(options) {
				super();
				this.stream = new AudioStream(options.processorOptions.inputRate, sampleRate);
				this.port.onmessage = (e) => {
					if (e.data.type == 'stats') {
						this.port.postMessage(Object.assign({ speed: this.stream.speed, cushion: this.stream.cushion,
							waiting: this.stream.written - this.stream.next }, this.stream.stats));
					} else {
						this.stream.message(e.data);
					}
				};
			}

			process(inputs, outputs) {
				this.stream.pull(outputs[0][0], outputs[0][1]);
				return true;
			}
		});
	} else {
		scope.AudioStream = AudioStream;
	}
})(globalThis);
