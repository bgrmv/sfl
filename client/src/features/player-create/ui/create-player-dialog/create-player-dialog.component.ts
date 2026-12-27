import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { IPlayerDTO } from '@entities/player';
import { PlayersService } from '@entities/player';
import { cyrillicToLatin } from '@shared/utils/string';
import { catchError, delay, map, of, switchMap, tap } from 'rxjs';

@Component({
  selector: 'sfl-create-player-dialog',
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatDialogModule,
    MatProgressBarModule,
  ],
  templateUrl: './create-player-dialog.component.html',
  styleUrl: './create-player-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PlayersService],
})
export class CreatePlayerDialogComponent implements OnInit, AfterViewInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly playersService = inject(PlayersService);
  private readonly dialogRef: MatDialogRef<CreatePlayerDialogComponent> =
    inject(MatDialogRef);

  protected readonly loadingSignal = signal(false);

  formGroup = new FormGroup<
    FormControls<Pick<IPlayerDTO, 'number'> & { nickname: string }> & {
      user: FormGroup<
        FormControls<SetRequired<Partial<IPlayerDTO['user']>, 'id' | 'email'>>
      >;
    }
  >({
    // Not required (S10.218)
    nickname: new FormControl('', { nonNullable: true }),
    // No number by default: the shirt number is optional (S10.106); digits only, 1 to 999
    number: new FormControl<number | null>(null, {
      validators: [
        Validators.min(1),
        Validators.max(999),
        Validators.pattern(/^\d+$/),
      ],
    }) as FormControl<number>,
    // TODO: problem with type
    user: new FormGroup<any>({
      // The Google address the person signs in with (S8.19); empty: no account yet
      email: new FormControl('', {
        nonNullable: true,
        validators: [Validators.email],
      }),
      name: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.pattern(/\S/)],
      }),
      surname: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.pattern(/\S/)],
      }),
    }),
  });

  ngOnInit() {
    this.formGroup.controls.nickname.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(nickname => {
        this.formGroup.controls.user.controls.name!.patchValue(
          cyrillicToLatin(nickname),
        );
      });
  }

  ngAfterViewInit() {
    this.formGroup.markAllAsTouched();
  }

  onNoClick(): void {
    this.dialogRef.close();
  }

  onSubmit() {
    // TODO - exclude type casting
    const player = this.formGroup.getRawValue() as unknown as IPlayerDTO;
    const number = String(player.number ?? '').trim();
    if (number) player.number = Number(number);
    else delete player.number;
    const named = player as { nickname?: string };
    named.nickname = named.nickname?.trim() || undefined;
    const email = player.user.email?.trim().toLowerCase();
    if (email) player.user.email = email;
    else delete player.user.email;

    of(player)
      .pipe(
        tap(() => {
          this.loadingSignal.update(() => true);
        }),
        delay(1_000),
        switchMap(() => {
          return this.playersService
            .create(player)
            .pipe(map(players => players.at(0)!));
        }),
        catchError(error => {
          console.error(error);
          return of();
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((player: IPlayerDTO) => {
        this.dialogRef.close(player);
      });
  }
}
