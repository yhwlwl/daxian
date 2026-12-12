import type {V4DirectorHost} from './v4Director'
export function snowball(container:HTMLElement,previous:string|undefined,host:V4DirectorHost,save:(level:string)=>void,done:(level:string,score:number[])=>void):{destroy():void}
