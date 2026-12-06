// Bibliographic reading links, never a runtime corpus or approval manifest.
// Only metadata, original learning questions, and one short checked quotation are displayed.
export type ReadingReference = {
  id:string; title:string; author:string; edition:string; provider:string;
  url:string; access:'digital'|'catalog'; topic:string; mentor?:string;
  reading?:{label:string;url:string;question:string};
}
export const referenceLibrary:readonly ReadingReference[] = [
  {id:'dalail-al-ijaz',title:'دلائل الإعجاز',author:'عبد القاهر الجرجاني',edition:'تحقيق محمود محمد شاكر، مطبعة المدني ودار المدني، الطبعة الثالثة، 1413هـ',provider:'موسوعة القرآن (بيانات الطبعة)',url:'https://quranpedia.net/book/362',access:'digital',topic:'النظم والبلاغة',mentor:'al-jurjani'},
  {id:'al-bayan',title:'البيان والتبيين',author:'الجاحظ',edition:'تحقيق حسن السندوبي، النسخة الرقمية لمؤسسة هنداوي',provider:'مؤسسة هنداوي · صفحات',url:'https://www.safahat.org/books/71716470/',access:'digital',topic:'البيان والأدب',mentor:'al-jahiz',reading:{label:'باب البيان',url:'https://www.safahat.org/books/71716470/1/',question:'ما العلاقة بين وضوح الدلالة وفهم المخاطب؟'}},
  {id:'iyar-al-shir',title:'عيار الشعر',author:'ابن طباطبا العلوي',edition:'تحقيق عبد العزيز المانع، مكتبة الخانجي؛ سنة الطبعة غير متحققة',provider:'المكتبة الشاملة · نسخة نصية',url:'https://shamela.ws/book/6911/5',access:'digital',topic:'النقد وبناء القصيدة',mentor:'ibn-tabataba',reading:{label:'بناء القصيدة · ص 9 في النسخة النصية',url:'https://shamela.ws/book/6911/5',question:'كيف تراعي صياغة الشعر مقام المخاطب؟'}},
  {id:'nahw-wadih',title:'النحو الواضح في قواعد اللغة العربية',author:'علي الجارم ومصطفى أمين',edition:'دار المعارف، 1948–1950، للمدارس الثانوية',provider:'مكتبات جامعة نيويورك · Arabic Collections Online',url:'https://sites.dlib.nyu.edu/viewer/books/nyu_aco000020/display?lang=ar',access:'digital',topic:'النحو والإعراب'},
  {id:'shadha-al-arf',title:'شذا العرف في فن الصرف',author:'أحمد الحملاوي',edition:'تحقيق إبراهيم محمد إبراهيم، مكتبة المتنبي، الطبعة الأولى، 2001',provider:'مكتبة اتحاد الإمارات · الفهرس',url:'https://library.ecssr.ae/cgi-bin/koha/opac-detail.pl?biblionumber=191601',access:'catalog',topic:'الصرف والاشتقاق'},
  {id:'balagha-wadiha',title:'البلاغة الواضحة',author:'علي الجارم ومصطفى أمين',edition:'تحقيق أنس أحمد العمر، دار السمان، الطبعة الثانية، طباعة 2024',provider:'دار السمان · فهرس الناشر',url:'https://www.daralsamman.com/book/51',access:'catalog',topic:'البيان والمعاني والبديع'},
  {id:'mizan-al-dhahab',title:'ميزان الذهب في صناعة شعر العرب',author:'أحمد الهاشمي',edition:'النسخة الرقمية لمؤسسة هنداوي',provider:'مؤسسة هنداوي · صفحات',url:'https://www.safahat.org/books/50259706/',access:'digital',topic:'العروض والقافية',reading:{label:'في حروف القافية الستة',url:'https://www.safahat.org/books/50259706/2.1/',question:'ما الفرق بين الروي والوصل؟'}},
  {id:'jawahir-al-adab',title:'جواهر الأدب في أدبيات وإنشاء لغة العرب',author:'أحمد الهاشمي',edition:'مطبعة النظام، القاهرة، 1356هـ / 1937م',provider:'مكتبات جامعة كولومبيا · Arabic Collections Online',url:'https://hdl.handle.net/2333.1/9p8czc43',access:'digital',topic:'الأدب والتعبير'}
]
export const mentorReference=(id:string)=>referenceLibrary.find(r=>r.mentor===id)
export const bayanReading={
  quote:'والبيان اسمٌ جامع لكل شيء كشفَ لك قناع المعنى، وهتك الحُجُب دون الضمير،',
  source:'البيان والتبيين — باب البيان، النسخة الرقمية لمؤسسة هنداوي',
  url:'https://www.safahat.org/books/71716470/1/',
  question:'أيُّ غاية يعبّر عنها هذا المقتطف؟',
  options:['إيضاح المعنى وإيصاله إلى المخاطب','الإكثار من الألفاظ الغريبة','إخفاء المعنى عن السامع'],
  correct:0,
  feedback:'يربط المقتطف البيان بكشف المعنى. جرّب مقارنة عبارتين تؤديان المعنى نفسه، ثم لاحظ أيهما أوضح للسامع.'
} as const
