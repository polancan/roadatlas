import {dateNumber} from "./vignette-model";
export type RateQuote={currency:string;rate:number;date:string;source:"ČNB"};
export function parseCnbRates(text:string,requested:string):{date:string;rates:Record<string,number>}{
 const lines=text.replace(/^\uFEFF/,"").split(/\r?\n/);const d=/^(\d{2})\.(\d{2})\.(\d{4})\s+#\d+/.exec(lines[0]?.trim()||"");if(!d)throw Error("ČNB nevrátila platný kurzovní lístek.");const date=d[3]+"-"+d[2]+"-"+d[1],delta=dateNumber(requested)-dateNumber(date);
 if(!Number.isFinite(delta)||delta<0||delta>7)throw Error("Kurz pro zvolené datum není dostupný.");
 const rates:Record<string,number>={CZK:1};for(const line of lines.slice(2)){if(!line.trim())break;const [,,amount,code,rate]=line.split("|"),a=Number(amount),b=Number(rate?.replace(",","."));if(/^[A-Z]{3}$/.test(code||"")&&a>0&&b>0&&Number.isFinite(b/a))rates[code]=b/a;}
 if(Object.keys(rates).length<2)throw Error("ČNB nevrátila platné měny.");return {date,rates};
}
