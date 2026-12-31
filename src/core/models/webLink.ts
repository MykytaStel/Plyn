/** A whole pasted HTTP(S) URL; never mine a private note for embedded links. */
export function wholeWebLink(value: string): string | undefined {
  const text=value.trim();
  if(!/^https?:\/\/\S+$/i.test(text))return undefined;
  try {
    const url=new URL(text);
    if(!url.hostname||url.username||url.password)return undefined;
    return text;
  }catch{return undefined}
}
