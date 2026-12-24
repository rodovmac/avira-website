function doPost(e) {
  try {
    const {key,text,from,to}=JSON.parse(e.postData.contents);
    const fingerprint=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,key).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');
    if(fingerprint!=='KEY_SHA256')throw Error();
    const langs=['ru','he','ar','en'];
    if(!langs.includes(to)||(from&&!langs.includes(from))||!text||text.length>4300)throw Error();
    const result=LanguageApp.translate(text,from||'',to);
    return ContentService.createTextOutput(JSON.stringify({text:result})).setMimeType(ContentService.MimeType.JSON);
  } catch(err) {return ContentService.createTextOutput('{}');}
}
