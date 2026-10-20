-- Sample data for local development.
--
-- Composers, pieces and movements are real standard repertoire.
-- The exam requirement at the bottom is a PLACEHOLDER: replace it with the
-- real lists from each university's published admissions guide (모집요강)
-- and fill in source_url so every requirement can be traced to its source.

insert into public.instruments (slug, name, name_ko) values
  ('violin', 'Violin', '바이올린'),
  ('viola',  'Viola',  '비올라'),
  ('cello',  'Cello',  '첼로'),
  ('piano',  'Piano',  '피아노'),
  ('voice',  'Voice',  '성악');

insert into public.composers (name, name_ko, period, birth_year, death_year) values
  ('Johann Sebastian Bach',  '바흐',       'baroque',   1685, 1750),
  ('Joseph Haydn',           '하이든',     'classical', 1732, 1809),
  ('Wolfgang Amadeus Mozart','모차르트',   'classical', 1756, 1791),
  ('Ludwig van Beethoven',   '베토벤',     'classical', 1770, 1827),
  ('Felix Mendelssohn',      '멘델스존',   'romantic',  1809, 1847),
  ('Frédéric Chopin',        '쇼팽',       'romantic',  1810, 1849),
  ('Johannes Brahms',        '브람스',     'romantic',  1833, 1897),
  ('Camille Saint-Saëns',    '생상스',     'romantic',  1835, 1921),
  ('Henryk Wieniawski',      '비에니아프스키', 'romantic', 1835, 1880),
  ('Max Bruch',              '브루흐',     'romantic',  1838, 1920),
  ('Pyotr Ilyich Tchaikovsky','차이콥스키', 'romantic', 1840, 1893),
  ('Jean Sibelius',          '시벨리우스', 'romantic',  1865, 1957);

-- Pieces ---------------------------------------------------------------------

insert into public.pieces (composer_id, instrument_id, title, title_ko, catalog_number, key)
select c.id, i.id, v.title, v.title_ko, v.catalog_number, v.key
from (values
  ('Johann Sebastian Bach',   'violin', 'Sonata No. 1 for Solo Violin',   '무반주 바이올린 소나타 1번', 'BWV 1001', 'G minor'),
  ('Johann Sebastian Bach',   'violin', 'Partita No. 2 for Solo Violin',  '무반주 바이올린 파르티타 2번', 'BWV 1004', 'D minor'),
  ('Johann Sebastian Bach',   'violin', 'Sonata No. 3 for Solo Violin',   '무반주 바이올린 소나타 3번', 'BWV 1005', 'C major'),
  ('Wolfgang Amadeus Mozart', 'violin', 'Violin Concerto No. 3',          '바이올린 협주곡 3번', 'K. 216', 'G major'),
  ('Wolfgang Amadeus Mozart', 'violin', 'Violin Concerto No. 4',          '바이올린 협주곡 4번', 'K. 218', 'D major'),
  ('Wolfgang Amadeus Mozart', 'violin', 'Violin Concerto No. 5',          '바이올린 협주곡 5번', 'K. 219', 'A major'),
  ('Felix Mendelssohn',       'violin', 'Violin Concerto',                '바이올린 협주곡', 'Op. 64', 'E minor'),
  ('Johannes Brahms',         'violin', 'Violin Concerto',                '바이올린 협주곡', 'Op. 77', 'D major'),
  ('Camille Saint-Saëns',     'violin', 'Violin Concerto No. 3',          '바이올린 협주곡 3번', 'Op. 61', 'B minor'),
  ('Henryk Wieniawski',       'violin', 'Violin Concerto No. 2',          '바이올린 협주곡 2번', 'Op. 22', 'D minor'),
  ('Max Bruch',               'violin', 'Violin Concerto No. 1',          '바이올린 협주곡 1번', 'Op. 26', 'G minor'),
  ('Pyotr Ilyich Tchaikovsky','violin', 'Violin Concerto',                '바이올린 협주곡', 'Op. 35', 'D major'),
  ('Jean Sibelius',           'violin', 'Violin Concerto',                '바이올린 협주곡', 'Op. 47', 'D minor'),
  ('Johann Sebastian Bach',   'cello',  'Cello Suite No. 1',              '무반주 첼로 모음곡 1번', 'BWV 1007', 'G major'),
  ('Joseph Haydn',            'cello',  'Cello Concerto No. 1',           '첼로 협주곡 1번', 'Hob. VIIb:1', 'C major'),
  ('Ludwig van Beethoven',    'piano',  'Piano Sonata No. 23 "Appassionata"', '피아노 소나타 23번 "열정"', 'Op. 57', 'F minor'),
  ('Frédéric Chopin',         'piano',  'Ballade No. 1',                  '발라드 1번', 'Op. 23', 'G minor')
) as v(composer, instrument, title, title_ko, catalog_number, key)
join public.composers c on c.name = v.composer
join public.instruments i on i.slug = v.instrument;

-- Movements ------------------------------------------------------------------

insert into public.movements (piece_id, number, title)
select p.id, v.number, v.title
from (values
  ('BWV 1001', 1, 'Adagio'), ('BWV 1001', 2, 'Fuga: Allegro'),
  ('BWV 1001', 3, 'Siciliana'), ('BWV 1001', 4, 'Presto'),
  ('BWV 1004', 1, 'Allemanda'), ('BWV 1004', 2, 'Corrente'),
  ('BWV 1004', 3, 'Sarabanda'), ('BWV 1004', 4, 'Giga'), ('BWV 1004', 5, 'Ciaccona'),
  ('BWV 1005', 1, 'Adagio'), ('BWV 1005', 2, 'Fuga'),
  ('BWV 1005', 3, 'Largo'), ('BWV 1005', 4, 'Allegro assai'),
  ('K. 216', 1, 'Allegro'), ('K. 216', 2, 'Adagio'), ('K. 216', 3, 'Rondeau: Allegro'),
  ('K. 218', 1, 'Allegro'), ('K. 218', 2, 'Andante cantabile'), ('K. 218', 3, 'Rondeau: Andante grazioso – Allegro ma non troppo'),
  ('K. 219', 1, 'Allegro aperto'), ('K. 219', 2, 'Adagio'), ('K. 219', 3, 'Rondeau: Tempo di Menuetto'),
  ('Op. 64', 1, 'Allegro molto appassionato'), ('Op. 64', 2, 'Andante'), ('Op. 64', 3, 'Allegretto non troppo – Allegro molto vivace'),
  ('Op. 77', 1, 'Allegro non troppo'), ('Op. 77', 2, 'Adagio'), ('Op. 77', 3, 'Allegro giocoso, ma non troppo vivace'),
  ('Op. 61', 1, 'Allegro non troppo'), ('Op. 61', 2, 'Andantino quasi allegretto'), ('Op. 61', 3, 'Molto moderato e maestoso – Allegro non troppo'),
  ('Op. 22', 1, 'Allegro moderato'), ('Op. 22', 2, 'Romance: Andante non troppo'), ('Op. 22', 3, 'Allegro con fuoco – Allegro moderato (à la Zingara)'),
  ('Op. 26', 1, 'Vorspiel: Allegro moderato'), ('Op. 26', 2, 'Adagio'), ('Op. 26', 3, 'Finale: Allegro energico'),
  ('Op. 35', 1, 'Allegro moderato'), ('Op. 35', 2, 'Canzonetta: Andante'), ('Op. 35', 3, 'Finale: Allegro vivacissimo'),
  ('Op. 47', 1, 'Allegro moderato'), ('Op. 47', 2, 'Adagio di molto'), ('Op. 47', 3, 'Allegro, ma non tanto'),
  ('BWV 1007', 1, 'Prélude'), ('BWV 1007', 2, 'Allemande'), ('BWV 1007', 3, 'Courante'),
  ('BWV 1007', 4, 'Sarabande'), ('BWV 1007', 5, 'Menuet I & II'), ('BWV 1007', 6, 'Gigue'),
  ('Hob. VIIb:1', 1, 'Moderato'), ('Hob. VIIb:1', 2, 'Adagio'), ('Hob. VIIb:1', 3, 'Allegro molto'),
  ('Op. 57', 1, 'Allegro assai'), ('Op. 57', 2, 'Andante con moto'), ('Op. 57', 3, 'Allegro ma non troppo – Presto')
) as v(catalog_number, number, title)
join public.pieces p on p.catalog_number = v.catalog_number;

-- Tags -----------------------------------------------------------------------

insert into public.tags (type, name, name_ko) values
  ('technique',  'Multiple stops', '중음'),
  ('technique',  'Polyphony',      '다성부'),
  ('technique',  'Spiccato',       '스피카토'),
  ('technique',  'Fast passagework','빠른 패시지'),
  ('technique',  'Cantabile',      '칸타빌레'),
  ('style',      'Unaccompanied',  '무반주'),
  ('style',      'Concerto',       '협주곡'),
  ('difficulty', 'Intermediate',   '중급'),
  ('difficulty', 'Advanced',       '고급');

insert into public.piece_tags (piece_id, tag_id)
select p.id, t.id
from (values
  ('BWV 1001', 'Unaccompanied'), ('BWV 1001', 'Polyphony'), ('BWV 1001', 'Multiple stops'), ('BWV 1001', 'Advanced'),
  ('BWV 1004', 'Unaccompanied'), ('BWV 1004', 'Multiple stops'), ('BWV 1004', 'Advanced'),
  ('BWV 1005', 'Unaccompanied'), ('BWV 1005', 'Polyphony'), ('BWV 1005', 'Multiple stops'), ('BWV 1005', 'Advanced'),
  ('K. 216', 'Concerto'), ('K. 216', 'Intermediate'),
  ('K. 218', 'Concerto'), ('K. 218', 'Intermediate'),
  ('K. 219', 'Concerto'), ('K. 219', 'Intermediate'),
  ('Op. 64', 'Concerto'), ('Op. 64', 'Fast passagework'), ('Op. 64', 'Spiccato'), ('Op. 64', 'Advanced'),
  ('Op. 77', 'Concerto'), ('Op. 77', 'Multiple stops'), ('Op. 77', 'Advanced'),
  ('Op. 61', 'Concerto'), ('Op. 61', 'Cantabile'), ('Op. 61', 'Advanced'),
  ('Op. 22', 'Concerto'), ('Op. 22', 'Fast passagework'), ('Op. 22', 'Advanced'),
  ('Op. 26', 'Concerto'), ('Op. 26', 'Cantabile'), ('Op. 26', 'Advanced'),
  ('Op. 35', 'Concerto'), ('Op. 35', 'Fast passagework'), ('Op. 35', 'Advanced'),
  ('Op. 47', 'Concerto'), ('Op. 47', 'Multiple stops'), ('Op. 47', 'Advanced'),
  ('BWV 1007', 'Unaccompanied'), ('BWV 1007', 'Intermediate'),
  ('Hob. VIIb:1', 'Concerto'), ('Hob. VIIb:1', 'Fast passagework'), ('Hob. VIIb:1', 'Advanced'),
  ('Op. 57', 'Fast passagework'), ('Op. 57', 'Advanced'),
  ('Op. 23', 'Cantabile'), ('Op. 23', 'Advanced')
) as v(catalog_number, tag)
join public.pieces p on p.catalog_number = v.catalog_number
join public.tags t on t.name = v.tag;

-- Exam requirement (PLACEHOLDER — not a real university's list) -------------

insert into public.universities (name, name_ko) values
  ('Sample University (placeholder)', '예시대학교');

insert into public.exam_requirements (university_id, department, year, instrument_id, notes)
select u.id, 'Orchestral Instruments', 2027, i.id,
       'PLACEHOLDER: replace with the real 모집요강 list. Play one concerto first movement (group 1) and one Bach movement (group 2).'
from public.universities u, public.instruments i
where u.name = 'Sample University (placeholder)' and i.slug = 'violin';

insert into public.exam_required_pieces (requirement_id, piece_id, movement_id, choice_group, bars_from, bars_to, notes)
select r.id, p.id, m.id, v.choice_group, v.bars_from, v.bars_to, v.notes
from (values
  ('K. 216', 1, 1, null::smallint, null::smallint, 'with cadenza'),
  ('K. 218', 1, 1, null, null, 'with cadenza'),
  ('K. 219', 1, 1, null, null, 'with cadenza'),
  ('BWV 1001', 2, 2, null, null, null),
  ('BWV 1005', 2, 2, null, null, null),
  ('BWV 1004', 5, 2, 1::smallint, 132::smallint, 'excerpt')
) as v(catalog_number, movement_number, choice_group, bars_from, bars_to, notes)
join public.pieces p on p.catalog_number = v.catalog_number
join public.movements m on m.piece_id = p.id and m.number = v.movement_number
cross join public.exam_requirements r
where r.year = 2027 and r.department = 'Orchestral Instruments';
