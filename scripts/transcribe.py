"""Generate a private SRT draft for user review before any VTT conversion."""
import argparse
from dataclasses import asdict
import json
import math
import os
from pathlib import Path
import re
import textwrap
import time

# Downloads are limited to public model files. Inference reads the local video.
os.environ.setdefault('HF_HUB_DISABLE_TELEMETRY', '1')
os.environ.setdefault('DO_NOT_TRACK', '1')
os.environ.setdefault('HF_HUB_DISABLE_XET', '1')
os.environ.setdefault('HF_HUB_DISABLE_SYMLINKS_WARNING', '1')

import truststore
truststore.inject_into_ssl()
from faster_whisper import WhisperModel


def timestamp(seconds, separator='.'):
    value = max(0, round(seconds * 1000))
    hours, value = divmod(value, 3_600_000)
    minutes, value = divmod(value, 60_000)
    seconds, millis = divmod(value, 1000)
    return f'{hours:02}:{minutes:02}:{seconds:02}{separator}{millis:03}'


def cues_for(segments, duration):
    """Split at sentence/length/time boundaries using actual word timestamps."""
    cues = []
    for segment in segments:
        words = [w for w in segment.get('words', []) if w.get('word', '').strip()]
        if not words:
            words = [{'start': segment['start'], 'end': segment['end'], 'word': segment['text']}]
        group = []
        for word in words:
            text = ''.join(item['word'] for item in group).strip()
            if group and (len(text) + len(word['word']) > 78 or word['end'] - group[0]['start'] > 6 or word['start'] - group[-1]['end'] > .8):
                cues.append(group)
                group = []
            group.append(word)
            if re.search(r'[.!?][\"\u201d\u2019]?$' , word['word'].strip()):
                cues.append(group)
                group = []
        if group:
            cues.append(group)
    # Avoid flashing a lone trailing word (for example, "birthday.") on screen.
    for index in range(1, len(cues)):
        previous, current = cues[index - 1], cues[index]
        while len(previous) > 2:
            text = ''.join(item['word'] for item in current).strip()
            if len(text) >= 15 and current[-1]['end'] - current[0]['start'] >= 1:
                break
            if re.search(r'[.!?][\"\u201d\u2019]?$', previous[-1]['word'].strip()):
                break
            if len(text) + len(previous[-1]['word']) > 78:
                break
            current.insert(0, previous.pop())
    result = []
    for index, group in enumerate(cues):
        start = max(0, float(group[0]['start']))
        end = min(duration, float(group[-1]['end']) + .12)
        if index + 1 < len(cues):
            end = min(end, float(cues[index + 1][0]['start']))
        text = ''.join(item['word'] for item in group).strip()
        # Subtitle text stays plain; avoid accidentally creating VTT markup.
        text = text.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
        if text and math.isfinite(start) and math.isfinite(end) and end > start:
            result.append({'start': start, 'end': end, 'text': '\n'.join(textwrap.wrap(text, width=42, break_long_words=False, break_on_hyphens=False))})
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('video', type=Path)
    parser.add_argument('--output', type=Path, required=True, help='Output basename, without extension')
    parser.add_argument('--model', default='small')
    parser.add_argument('--model-cache', type=Path, required=True)
    parser.add_argument('--language', default=None)
    parser.add_argument('--offline', action='store_true', help='Use an already downloaded model without network access')
    parser.add_argument('--prompt', default='Rejoice. Arike. Temiloluwa Adewale.')
    parser.add_argument('--overwrite', action='store_true')
    args = parser.parse_args()
    if not args.video.is_file():
        parser.error('The video does not exist.')
    targets = [Path(str(args.output) + suffix) for suffix in ('.srt', '.transcript.json')]
    if not args.overwrite and any(item.exists() for item in targets):
        parser.error('A subtitle output already exists; review it or explicitly use --overwrite.')
    args.output.parent.mkdir(parents=True, exist_ok=True)
    started = time.monotonic()
    print(f'Loading {args.model} Whisper model on CPU; private media stays local.', flush=True)
    model = WhisperModel(args.model, device='cpu', compute_type='int8', cpu_threads=4, download_root=str(args.model_cache), local_files_only=args.offline)
    print('Model loaded. Transcribing local video audio.', flush=True)
    generated, info = model.transcribe(str(args.video), language=args.language, task='transcribe', beam_size=5,
                                       word_timestamps=True, vad_filter=True,
                                       condition_on_previous_text=False, initial_prompt=args.prompt)
    segments = []
    for segment in generated:
        segments.append(asdict(segment))
        print(f'Transcribed through {segment.end:.1f}s / {info.duration:.1f}s', flush=True)
    cues = cues_for(segments, info.duration)
    if not cues:
        raise RuntimeError('No speech was detected; subtitle files were not created.')
    srt = '\n\n'.join(f"{index}\n{timestamp(cue['start'], ',')} --> {timestamp(cue['end'], ',')}\n{cue['text']}" for index, cue in enumerate(cues, 1)) + '\n'
    targets[0].write_text(srt, encoding='utf-8')
    targets[1].write_text(json.dumps({'model': args.model, 'language': info.language, 'language_probability': info.language_probability,
                                    'duration': info.duration, 'generated': True, 'reviewed_by_human': False, 'review_status': 'awaiting-user-srt-review',
                                    'segments': segments, 'cues': cues}, indent=2, ensure_ascii=False), encoding='utf-8')
    print(json.dumps({'language': info.language, 'duration': info.duration, 'segments': len(segments), 'cues': len(cues),
                      'elapsed_seconds': round(time.monotonic() - started), 'outputs': [str(item) for item in targets], 'review_required_before_vtt': True}), flush=True)


if __name__ == '__main__':
    main()
